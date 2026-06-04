const { Worker } = require('bullmq');
const { connection } = require('./queue');
const db = require('../db/connection');
const axios = require('axios');
const path = require('path');
const fs = require('fs');
const { validateFields } = require('../services/validation.service');

const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(__dirname, '..', '..', '..', 'uploads');

const processDocument = async (job) => {
  const { documentId, jobId, storageKey } = job.data;

  try {
    await db('extraction_jobs').where({ id: jobId }).update({
      status: 'processing',
      started_at: new Date()
    });

    await db('documents').where({ id: documentId }).update({ status: 'processing' });

    const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000';

    // Build the ML request body.
    // In production the ML service runs on a different host and cannot access
    // the backend's local filesystem, so we send the file as a base64 string.
    // In local dev (Docker shared volume) we fall back to image_path.
    let mlPayload;
    const localFilePath = path.join(UPLOADS_DIR, storageKey);

    if (fs.existsSync(localFilePath)) {
      const fileBuffer = fs.readFileSync(localFilePath);
      mlPayload = { image_base64: fileBuffer.toString('base64') };
    } else {
      // Legacy fallback for Docker shared-volume dev setup
      mlPayload = { image_path: `/uploads/${storageKey}` };
    }

    const mlResponse = await axios.post(`${ML_SERVICE_URL}/predict`, mlPayload, {
      timeout: 120000, // 2 min — ML inference can be slow on CPU
    });

    if (!mlResponse.data.success) {
      throw new Error('ML Service failed to process document');
    }

    const rawFields = mlResponse.data.data;

    const { fieldValidation, flags, needsReview } = validateFields(rawFields);

    const insertData = Object.keys(fieldValidation).map(key => ({
      document_id: documentId,
      field_name: key,
      value: String(fieldValidation[key].value),
      confidence: fieldValidation[key].confidence,
      source: fieldValidation[key].source,
      validation_status: fieldValidation[key].validation_status,
      is_corrected: false
    }));

    if (insertData.length > 0) {
      await db('extracted_fields').insert(insertData);
    }

    if (flags.length > 0) {
      await db('documents').where({ id: documentId }).update({
        flags: JSON.stringify(flags)
      });
    }

    const finalStatus = needsReview ? 'needs_review' : 'completed';

    await db('extraction_jobs').where({ id: jobId }).update({
      status: 'completed',
      finished_at: new Date()
    });

    await db('documents').where({ id: documentId }).update({ status: finalStatus });

    console.log(`Processed document ${documentId} → ${finalStatus} [flags: ${flags.join(', ') || 'none'}]`);
  } catch (error) {
    console.error(`Failed to process document ${documentId}:`, error.message);

    await db('extraction_jobs').where({ id: jobId }).update({
      status: 'failed',
      error_message: error.message,
      finished_at: new Date()
    });

    await db('documents').where({ id: documentId }).update({ status: 'failed' });

    throw error;
  }
};

const worker = new Worker('document-processing', processDocument, { connection });

worker.on('completed', job => {
  console.log(`Job ${job.id} completed`);
});

worker.on('failed', (job, err) => {
  console.error(`Job ${job.id} failed: ${err.message}`);
});

module.exports = worker;
