const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const { AppError } = require('../utils/errors');

/**
 * Verifies the Bearer JWT and attaches the active database user to req.user.
 */
async function authenticateToken(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
      throw new AppError('Authentication required. Please log in.', 401);
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET is not configured on the server.');
    }

    const decoded = jwt.verify(token, secret);
    const [rows] = await pool.execute(
      'SELECT id, full_name, email, role, is_active FROM users WHERE id = ? LIMIT 1',
      [decoded.id]
    );

    if (rows.length === 0) {
      throw new AppError('User account no longer exists.', 401);
    }

    const user = rows[0];
    if (!user.is_active) {
      throw new AppError('This account has been deactivated. Contact an administrator.', 403);
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return next(new AppError('Invalid or expired session token. Please log in again.', 401));
    }
    next(err);
  }
}

/**
 * Restricts route access to users whose role is in the allowed list.
 */
function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          `Access denied. Requires one of the following roles: ${allowedRoles.join(', ')}.`,
          403
        )
      );
    }
    next();
  };
}

module.exports = {
  authenticateToken,
  authorizeRoles,
};
