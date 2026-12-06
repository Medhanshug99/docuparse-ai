require('dotenv').config();
require('./config/env');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(helmet());
app.use(morgan('dev'));
app.use(express.json());

const authRoutes = require('./routes/auth');
const documentRoutes = require('./routes/document');
const metricsRoutes = require('./routes/metrics');

app.use('/api/auth', authRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/metrics', metricsRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
});

// Return JSON errors for Multer upload failures and other middleware errors
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({
      success: false,
      error: { code: err.code || 'UPLOAD_ERROR', message: err.message },
    });
  }
  if (err && err.message && err.message.includes('Invalid file type')) {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_FILE_TYPE', message: err.message },
    });
  }
  if (err) {
    return res.status(err.status || 500).json({
      success: false,
      error: { message: err.message || 'Internal server error' },
    });
  }
  next();
});

if (require.main === module) {
  require('./workers/document.worker');
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = app;
