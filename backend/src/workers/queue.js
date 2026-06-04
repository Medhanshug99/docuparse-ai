const { Queue } = require('bullmq');

// Build connection config — supports both local Redis and Upstash (TLS + password)
const connection = {
  host: process.env.REDIS_HOST || '127.0.0.1',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  ...(process.env.REDIS_PASSWORD && { password: process.env.REDIS_PASSWORD }),
  ...(process.env.REDIS_TLS === 'true' && { tls: {} }),
};

const documentQueue = new Queue('document-processing', { connection });

module.exports = {
  documentQueue,
  connection
};
