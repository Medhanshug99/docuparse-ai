const db = require('../db/connection');
const { documentQueue } = require('../workers/queue');
const path = require('path');
const fs = require('fs');

const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(__dirname, '..', '..', '..', 'uploads');

const createDocument = async (file, userId) => {
  const trx = await db.transaction();
  try {
    const [document] = await trx('documents').insert({
      filename: file.originalname,
      storage_key: file.filename,
      uploaded_by: userId,
      status: 'queued'
    }).returning(['id', 'filename', 'status']);

    const [jobRecord] = await trx('extraction_jobs').insert({
      document_id: document.id,
      status: 'pending'
    }).returning(['id']);

    await trx.commit();

    await documentQueue.add(
      'extract',
      {
        documentId: document.id,
        jobId: jobRecord.id,
        storageKey: file.filename
      },
      {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000
        }
      }
    );

    return { documentId: document.id, jobId: jobRecord.id, status: 'queued' };
  } catch (error) {
    await trx.rollback();
    throw error;
  }
};

const getDocuments = async (userId, filters = {}) => {
  const query = db('documents').where({ uploaded_by: userId }).orderBy('created_at', 'desc');
  
  if (filters.status) {
    query.where('status', filters.status);
  }

  return query;
};

const getDocumentById = async (id, userId) => {
  return db('documents').where({ id, uploaded_by: userId }).first();
};

const getDocumentResult = async (id, userId) => {
  const document = await getDocumentById(id, userId);
  if (!document) throw new Error('Document not found');

  const fields = await db('extracted_fields').where({ document_id: id });
  const lineItems = await db('line_items').where({ document_id: id });

  const formattedFields = {};
  fields.forEach(f => {
    formattedFields[f.field_name] = {
      value: f.value,
      confidence: f.confidence,
      source: f.source,
      is_corrected: f.is_corrected,
      validation_status: f.validation_status || 'passed'
    };
  });

  return {
    id: document.id,
    filename: document.filename,
    document_type: document.doc_type,
    status: document.status,
    flags: document.flags || null,
    created_at: document.created_at,
    fields: formattedFields,
    line_items: lineItems
  };
};

const updateFields = async (id, userId, updates) => {
  const document = await getDocumentById(id, userId);
  if (!document) throw new Error('Document not found');

  const trx = await db.transaction();
  try {
    const fieldNames = updates.map(u => u.field_name);
    const existingFields = await trx('extracted_fields')
      .where({ document_id: id })
      .whereIn('field_name', fieldNames);

    const existingFieldMap = {};
    existingFields.forEach(f => { existingFieldMap[f.field_name] = f; });

    const reviewActions = updates.map(update => {
      const existing = existingFieldMap[update.field_name];
      return {
        document_id: id,
        user_id: userId,
        field_name: update.field_name,
        old_value: existing ? existing.value : null,
        new_value: update.new_value
      };
    });

    if (reviewActions.length > 0) {
      await trx('review_actions').insert(reviewActions);
    }

    const fieldsToInsert = [];
    
    for (const update of updates) {
      const { field_name, new_value } = update;
      const existing = existingFieldMap[field_name];
      
      if (existing) {
        await trx('extracted_fields')
          .where({ id: existing.id })
          .update({
            value: new_value,
            is_corrected: true
          });
      } else {
        fieldsToInsert.push({
          document_id: id,
          field_name,
          value: new_value,
          confidence: 1.0,
          source: 'human',
          is_corrected: true
        });
      }
    }

    if (fieldsToInsert.length > 0) {
      await trx('extracted_fields').insert(fieldsToInsert);
    }

    await trx('documents').where({ id }).update({ status: 'completed' });
    await trx.commit();
    return { success: true };
  } catch (error) {
    await trx.rollback();
    throw error;
  }
};

const deleteDocument = async (id, userId) => {
  const document = await getDocumentById(id, userId);
  if (!document) return false;

  await db('documents').where({ id, uploaded_by: userId }).del();

  if (document.storage_key) {
    const filePath = path.join(UPLOADS_DIR, document.storage_key);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  return true;
};

module.exports = {
  createDocument,
  getDocuments,
  getDocumentById,
  getDocumentResult,
  updateFields,
  deleteDocument
};
