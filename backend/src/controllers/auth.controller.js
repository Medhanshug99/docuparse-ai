const authService = require('../services/auth.service');
const { loginSchema, registerSchema } = require('../../../shared/schemas/auth.schema');

const register = async (req, res) => {
  try {
    const validatedData = registerSchema.parse(req.body);
    const { previewUrl, ...user } = await authService.registerUser(validatedData);
    res.status(201).json({
      success: true,
      message: 'Account created! Please check your email to verify your account.',
      data: { user, previewUrl },
    });
  } catch (error) {
    if (error.name === 'ZodError') {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', details: error.errors } });
    }
    res.status(400).json({ success: false, error: { message: error.message } });
  }
};

const login = async (req, res) => {
  try {
    const validatedData = loginSchema.parse(req.body);
    const result = await authService.loginUser(validatedData);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    if (error.name === 'ZodError') {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', details: error.errors } });
    }
    res.status(401).json({ success: false, error: { message: error.message } });
  }
};

const verifyEmail = async (req, res) => {
  try {
    const { token } = req.query;
    const result = await authService.verifyEmail(token);
    res.status(200).json({ success: true, message: 'Email verified successfully!', data: result });
  } catch (error) {
    res.status(400).json({ success: false, error: { message: error.message } });
  }
};

module.exports = { register, login, verifyEmail };
