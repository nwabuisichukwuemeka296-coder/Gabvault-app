const { pool } = require('../config/db');
const { AppError } = require('../utils/errors');
const { parsePositiveInt } = require('../utils/validators');

const VALID_ROLES = ['admin', 'manager', 'staff'];

/**
 * GET /api/users
 * Lists all users with their sales counts (Admin only).
 */
async function listUsers(req, res, next) {
  try {
    const [rows] = await pool.execute(
      `SELECT
         u.id,
         u.full_name,
         u.email,
         u.role,
         u.is_active,
         u.created_at,
         COUNT(s.id) AS sales_count,
         COALESCE(SUM(s.total_amount), 0) AS total_sales_value
       FROM users u
       LEFT JOIN sales_transactions s ON s.sold_by = u.id
       GROUP BY u.id
       ORDER BY u.created_at ASC`
    );

    res.json({
      success: true,
      data: { users: rows },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/users/:id
 * Updates a user's role or active status (Admin only).
 */
async function updateUser(req, res, next) {
  try {
    const targetId = parsePositiveInt(req.params.id, 'User ID');
    const { role, isActive } = req.body;

    const [existing] = await pool.execute(
      'SELECT id, full_name, email, role, is_active FROM users WHERE id = ? LIMIT 1',
      [targetId]
    );
    if (existing.length === 0) {
      throw new AppError('User not found.', 404);
    }

    const nextRole = role !== undefined ? role : existing[0].role;
    const nextActive = isActive !== undefined ? (isActive ? 1 : 0) : existing[0].is_active;

    if (!VALID_ROLES.includes(nextRole)) {
      throw new AppError(`Role must be one of: ${VALID_ROLES.join(', ')}.`, 400);
    }

    if (targetId === req.user.id && (nextRole !== 'admin' || nextActive === 0)) {
      throw new AppError('You cannot demote or deactivate your own administrator account.', 400);
    }

    await pool.execute(
      'UPDATE users SET role = ?, is_active = ? WHERE id = ?',
      [nextRole, nextActive, targetId]
    );

    const [[updated]] = await pool.execute(
      'SELECT id, full_name, email, role, is_active, created_at FROM users WHERE id = ?',
      [targetId]
    );

    res.json({
      success: true,
      message: 'User updated successfully.',
      data: { user: updated },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listUsers,
  updateUser,
};
