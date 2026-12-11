const { Worker, UnrecoverableError } = require('bullmq');
const { connection } = require('./queue');
const db = require('../db/connection');
const axios = require('axios');
const path = require('path');
const fs = require('fs');
const { validateFields } = require('../services/validation.service');
const cordMapping = require('../../../shared/cord_mapping.json');

const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(__dirname, '..', '..', '..', 'uploads');
const SOURCE_NAME = 'layoutlmv3_cord_easyocr';

const parseNumber = (val) => {
  if (val === null || val === undefined) return null;
  const cleaned = String(val).replace(/[^0-9.-]/g, '');
  if (!cleaned) return null;
  const num = parseFloat(cleaned);
  return Number.isNaN(num) ? null : num;
};

const parseIntSafe = (val) => {
  const num = parseNumber(val);
  return num === null ? null : Math.round(num);
};

/**
 * Maps raw ML service output ({ entities, fields }) into:
 * - scalarFields: keyed by app field name (total_amount, subtotal, tax, discount, etc.)
 * - lineItems: array of { description, quantity, unit_price, line_total, confidence }
 *
 * Note: Medhansh123/docuparse-layoutlmv3-cord is fine-tuned on CORD receipts and
 * does NOT predict merchant/vendor_name, invoice_number, invoice_date, or due_date.
 * Those fields are intentionally omitted rather than fabricated.
 */
const mapCordOutput = (mlData) => {
  const entities = Array.isArray(mlData?.entities) ? mlData.entities : [];
  const rawFields = mlData?.fields && typeof mlData.fields === 'object' ? mlData.fields : mlData || {};

  const fieldMap = cordMapping.field_map || {};
  const lineItemLabels = cordMapping.line_item_labels || {};

  const scalarFields = {};
  const lineItems = [];
  let currentRow = null;
  let currentConfs = [];

  const flushRow = () => {
    if (!currentRow) return;
    const avgConf = currentConfs.length > 0
      ? currentConfs.reduce((a, b) => a + b, 0) / currentConfs.length
      : 0;
    lineItems.push({
      description: currentRow.description || null,
      quantity: parseIntSafe(currentRow.quantity),
      unit_price: parseNumber(currentRow.unit_price),
      line_total: parseNumber(currentRow.line_total),
      confidence: Number(avgConf.toFixed(4)),
    });
    currentRow = null;
    currentConfs = [];
  };

  if (entities.length > 0) {
    for (const ent of entities) {
      const label = ent.label;
      if (fieldMap[label]) {
        const appField = fieldMap[label];
        scalarFields[appField] = {
          value: ent.value,
          confidence: ent.confidence ?? 0,
          source: SOURCE_NAME,
        };
      } else if (lineItemLabels[label]) {
        const col = lineItemLabels[label];
        // Start a new line-item row if this column is already populated on the current row
        if (!currentRow || currentRow[col] !== undefined) {
          flushRow();
          currentRow = {};
        }
        currentRow[col] = ent.value;
        if (typeof ent.confidence === 'number') {
          currentConfs.push(ent.confidence);
        }
      }
    }
    flushRow();
  } else {
    // Fallback if only fields dict is provided
    for (const [cordLabel, fieldObj] of Object.entries(rawFields)) {
      if (fieldMap[cordLabel]) {
        const appField = fieldMap[cordLabel];
        scalarFields[appField] = {
          value: Array.isArray(fieldObj.value) ? fieldObj.value.join(' ') : fieldObj.value,
          confidence: fieldObj.confidence ?? 0,
          source: fieldObj.source || SOURCE_NAME,
        };
      }
    }
  }

  return { scalarFields, lineItems };
};

const processDocument = async (job) => {
  const { documentId, jobId, storageKey } = job.data;

  try {
    await db('extraction_jobs').where({ id: jobId }).update({
      status: 'processing',
      started_at: new Date(),
    });

    await db('documents').where({ id: documentId }).update({ status: 'processing' });

    const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000';

    let mlPayload;
    const localFilePath = path.join(UPLOADS_DIR, storageKey);

    if (fs.existsSync(localFilePath)) {
      const fileBuffer = fs.readFileSync(localFilePath);
      mlPayload = { image_base64: fileBuffer.toString('base64') };
    } else {
      mlPayload = { image_path: `/uploads/${storageKey}` };
    }

    const mlResponse = await axios.post(`${ML_SERVICE_URL}/predict`, mlPayload, {
      timeout: 120000,
    });

    if (!mlResponse.data.success) {
      throw new Error('ML Service failed to process document');
    }

    const inferenceMode = mlResponse.data.inference_mode || 'unknown';
    const { scalarFields, lineItems } = mapCordOutput(mlResponse.data.data);
    const { fieldValidation, flags, needsReview } = validateFields(scalarFields);

    const insertData = Object.keys(fieldValidation).map((key) => ({
      document_id: documentId,
      field_name: key,
      value: String(fieldValidation[key].value),
      confidence: fieldValidation[key].confidence,
      source: fieldValidation[key].source,
      validation_status: fieldValidation[key].validation_status,
      is_corrected: false,
    }));

    if (insertData.length > 0) {
      await db('extracted_fields').insert(insertData);
    }

    if (lineItems.length > 0) {
      const lineItemRows = lineItems.map((item) => ({
        document_id: documentId,
        description: item.description,
        quantity: item.quantity,
        unit_price: item.unit_price,
        line_total: item.line_total,
        confidence: item.confidence,
      }));
      await db('line_items').insert(lineItemRows);
    }

    if (flags.length > 0) {
      await db('documents').where({ id: documentId }).update({
        flags: JSON.stringify(flags),
      });
    }

    const finalStatus = needsReview ? 'needs_review' : 'completed';

    await db('extraction_jobs').where({ id: jobId }).update({
      status: 'completed',
      finished_at: new Date(),
    });

    await db('documents').where({ id: documentId }).update({ status: finalStatus });

    console.log(`Processed document ${documentId} -> ${finalStatus} [inference_mode: ${inferenceMode}, flags: ${flags.join(', ') || 'none'}]`);
  } catch (error) {
    console.error(`Failed to process document ${documentId}:`, error.message);

    await db('extraction_jobs').where({ id: jobId }).update({
      status: 'failed',
      error_message: error.message,
      finished_at: new Date(),
    });

    await db('documents').where({ id: documentId }).update({ status: 'failed' });

    // Do not retry 4xx client errors from the ML service (e.g. corrupt/invalid file);
    // retry only on 5xx, timeouts, or network errors.
    if (error.response && error.response.status >= 400 && error.response.status < 500) {
      throw new UnrecoverableError(error.message);
    }

    throw error;
  }
};

const worker = new Worker('document-processing', processDocument, { connection });

worker.on('completed', (job) => {
  console.log(`Job ${job.id} completed`);
});

worker.on('failed', (job, err) => {
  console.error(`Job ${job?.id} failed: ${err.message}`);
});

module.exports = worker;
module.exports.mapCordOutput = mapCordOutput;
