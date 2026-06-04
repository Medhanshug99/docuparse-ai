require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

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

require('./workers/document.worker');

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
