const documentService = require('../services/document.service');
const { updateFieldsSchema } = require('../../../shared/schemas/document.schema');

const uploadDocument = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: { message: 'No file uploaded' } });
    }
    
    const result = await documentService.createDocument(req.file, req.user.id);
    res.status(202).json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: error.message } });
  }
};

const getDocuments = async (req, res) => {
  try {
    const docs = await documentService.getDocuments(req.user.id, req.query);
    res.status(200).json({ success: true, data: docs });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: error.message } });
  }
};

const getDocument = async (req, res) => {
  try {
    const doc = await documentService.getDocumentById(req.params.id, req.user.id);
    if (!doc) return res.status(404).json({ success: false, error: { message: 'Not found' } });
    res.status(200).json({ success: true, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: error.message } });
  }
};

const getResult = async (req, res) => {
  try {
    const result = await documentService.getDocumentResult(req.params.id, req.user.id);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    if (error.message === 'Document not found') return res.status(404).json({ success: false, error: { message: 'Not found' } });
    res.status(500).json({ success: false, error: { message: error.message } });
  }
};

const updateFields = async (req, res) => {
  try {
    const parsed = updateFieldsSchema.parse(req.body);
    await documentService.updateFields(req.params.id, req.user.id, parsed.updates);
    res.status(200).json({ success: true, message: 'Fields updated successfully' });
  } catch (error) {
    if (error.name === 'ZodError') {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: error.issues || error.errors }
      });
    }
    if (error.message === 'Document not found') {
      return res.status(404).json({ success: false, error: { message: 'Not found' } });
    }
    res.status(500).json({ success: false, error: { message: error.message } });
  }
};

const deleteDocument = async (req, res) => {
  try {
    const deleted = await documentService.deleteDocument(req.params.id, req.user.id);
    if (!deleted) {
      return res.status(404).json({ success: false, error: { message: 'Document not found' } });
    }
    res.status(200).json({ success: true, message: 'Document deleted' });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: error.message } });
  }
};

module.exports = {
  uploadDocument,
  getDocuments,
  getDocument,
  getResult,
  updateFields,
  deleteDocument
};
