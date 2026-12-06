const express = require('express');
const documentController = require('../controllers/document.controller');
const { authenticate } = require('../middlewares/auth.middleware');
const { upload } = require('../middlewares/upload.middleware');

const router = express.Router();

router.use(authenticate);

router.post('/upload', upload.single('document'), documentController.uploadDocument);
router.get('/', documentController.getDocuments);
router.get('/:id', documentController.getDocument);
router.get('/:id/result', documentController.getResult);
router.patch('/:id/fields', documentController.updateFields);
router.delete('/:id', documentController.deleteDocument);

module.exports = router;
