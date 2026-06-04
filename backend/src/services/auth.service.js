const db = require('../db/connection');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { sendVerificationEmail } = require('./email.service');

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_dev_key';
const SALT_ROUNDS = 10;

const registerUser = async ({ email, password, role }) => {
  const existingUser = await db('users').where({ email }).first();
  if (existingUser) throw new Error('User already exists');

  const password_hash = await bcrypt.hash(password, SALT_ROUNDS);
  const verify_token = crypto.randomUUID();

  const [newUser] = await db('users').insert({
    email,
    password_hash,
    role: role || 'reviewer',
    is_verified: true, // Auto-verify for now to allow login without email setup
    verify_token,
  }).returning(['id', 'email', 'role']);

  const previewUrl = await sendVerificationEmail(email, verify_token);
  return { ...newUser, previewUrl };
};

const loginUser = async ({ email, password }) => {
  const user = await db('users').where({ email }).first();
  if (!user) throw new Error('Invalid credentials');

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) throw new Error('Invalid credentials');

  if (!user.is_verified) {
    throw new Error('Please verify your email before logging in. Check your inbox.');
  }

  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: '1d' }
  );

  return { token, user: { id: user.id, email: user.email, role: user.role } };
};

const verifyEmail = async (token) => {
  if (!token) throw new Error('Invalid verification token');

  const user = await db('users').where({ verify_token: token }).first();
  if (!user) throw new Error('Invalid or expired verification token');

  await db('users').where({ id: user.id }).update({
    is_verified: true,
    verify_token: null,
  });

  return { email: user.email };
};

module.exports = { registerUser, loginUser, verifyEmail };
