const crypto = require('crypto');

const getJwtSecret = () => {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim() !== '') {
    return process.env.JWT_SECRET;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('FATAL: JWT_SECRET environment variable must be set in production.');
  }

  // Ephemeral per-process secret for local dev/test when JWT_SECRET is not set
  if (!global.__DOCUPARSE_DEV_JWT_SECRET) {
    global.__DOCUPARSE_DEV_JWT_SECRET = crypto.randomBytes(32).toString('hex');
  }
  return global.__DOCUPARSE_DEV_JWT_SECRET;
};

// Validate immediately on startup
const JWT_SECRET = getJwtSecret();

module.exports = {
  JWT_SECRET,
  getJwtSecret,
};
