const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const { AppError } = require('../utils/errors');
const { requireNonEmptyString, validateEmail } = require('../utils/validators');

function signToken(user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not configured on the server.');
  }
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    secret,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

/**
 * POST /api/auth/register
 * Registers a new user account with bcrypt password hashing and returns a JWT.
 */
async function register(req, res, next) {
  try {
    const { fullName, email, password } = req.body;
    const errors = {};

    const nameErr = requireNonEmptyString(fullName, 'Full name', 120);
    if (nameErr) errors.fullName = nameErr;

    const emailErr = validateEmail(email);
    if (emailErr) errors.email = emailErr;

    if (typeof password !== 'string' || password.length < 6) {
      errors.password = 'Password must be at least 6 characters long.';
    }

    if (Object.keys(errors).length > 0) {
      throw new AppError('Validation failed. Please check the highlighted fields.', 400, errors);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const [existing] = await pool.execute(
      'SELECT id FROM users WHERE email = ? LIMIT 1',
      [normalizedEmail]
    );
    if (existing.length > 0) {
      throw new AppError('An account with this email already exists.', 409);
    }

    // Grant admin role automatically only if this is the very first user in the database.
    const [[countRow]] = await pool.execute('SELECT COUNT(*) AS total FROM users');
    const assignedRole = countRow.total === 0 ? 'admin' : 'staff';

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.execute(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES (?, ?, ?, ?)`,
      [fullName.trim(), normalizedEmail, passwordHash, assignedRole]
    );

    const user = {
      id: result.insertId,
      full_name: fullName.trim(),
      email: normalizedEmail,
      role: assignedRole,
      is_active: 1,
    };

    const token = signToken(user);
    res.status(201).json({
      success: true,
      message: 'Account registered successfully.',
      data: { token, user },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/login
 * Authenticates a user by email and password and issues a JWT.
 */
async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const errors = {};

    const emailErr = validateEmail(email);
    if (emailErr) errors.email = emailErr;

    if (typeof password !== 'string' || password.length === 0) {
      errors.password = 'Password is required.';
    }

    if (Object.keys(errors).length > 0) {
      throw new AppError('Please provide both a valid email and password.', 400, errors);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const [rows] = await pool.execute(
      'SELECT id, full_name, email, password_hash, role, is_active FROM users WHERE email = ? LIMIT 1',
      [normalizedEmail]
    );

    if (rows.length === 0) {
      throw new AppError('Invalid email or password.', 401);
    }

    const userRecord = rows[0];
    if (!userRecord.is_active) {
      throw new AppError('Your account has been deactivated. Contact an administrator.', 403);
    }

    const passwordMatches = await bcrypt.compare(password, userRecord.password_hash);
    if (!passwordMatches) {
      throw new AppError('Invalid email or password.', 401);
    }

    const user = {
      id: userRecord.id,
      full_name: userRecord.full_name,
      email: userRecord.email,
      role: userRecord.role,
      is_active: userRecord.is_active,
    };

    const token = signToken(user);
    res.json({
      success: true,
      message: 'Logged in successfully.',
      data: { token, user },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/auth/me
 */
async function getMe(req, res) {
  res.json({
    success: true,
    data: { user: req.user },
  });
}

module.exports = {
  register,
  login,
  getMe,
};
