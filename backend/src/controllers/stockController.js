const { pool } = require('../config/db');
const { AppError } = require('../utils/errors');
const { parsePositiveInt, validateDateRange } = require('../utils/validators');

const ALLOWED_MANUAL_TYPES = ['RESTOCK', 'ADJUSTMENT', 'RETURN'];

/**
 * POST /api/stock/adjust
 * Atomically adjusts product stock and records a stock_movements audit entry.
 */
async function adjustStock(req, res, next) {
  const conn = await pool.getConnection();
  try {
    const { productId, movementType, quantityChange, reason } = req.body;

    const parsedProductId = parsePositiveInt(productId, 'Product');
    if (!ALLOWED_MANUAL_TYPES.includes(movementType)) {
      throw new AppError(`movementType must be one of: ${ALLOWED_MANUAL_TYPES.join(', ')}.`, 400);
    }

    const delta = Number(quantityChange);
    if (!Number.isInteger(delta) || delta === 0) {
      throw new AppError('quantityChange must be a non-zero whole number.', 400);
    }

    if ((movementType === 'RESTOCK' || movementType === 'RETURN') && delta < 0) {
      throw new AppError(`${movementType} quantityChange must be a positive number.`, 400);
    }

    await conn.beginTransaction();

    const [rows] = await conn.execute(
      'SELECT id, name, sku, stock_quantity FROM products WHERE id = ? FOR UPDATE',
      [parsedProductId]
    );
    if (rows.length === 0) {
      throw new AppError('Product not found.', 404);
    }

    const product = rows[0];
    const previousQty = product.stock_quantity;
    const newQty = previousQty + delta;

    if (newQty < 0) {
      throw new AppError(
        `Adjustment would result in negative stock (${newQty}). Current stock is ${previousQty}.`,
        400
      );
    }

    await conn.execute(
      'UPDATE products SET stock_quantity = ? WHERE id = ?',
      [newQty, parsedProductId]
    );

    const cleanReason =
      typeof reason === 'string' && reason.trim()
        ? reason.trim().slice(0, 255)
        : `${movementType} recorded by ${req.user.full_name}`;

    const [movResult] = await conn.execute(
      `INSERT INTO stock_movements
        (product_id, movement_type, quantity_change, previous_quantity, new_quantity, reason, performed_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [parsedProductId, movementType, delta, previousQty, newQty, cleanReason, req.user.id]
    );

    await conn.commit();

    const [[movement]] = await pool.execute(
      `SELECT
         sm.*,
         p.name AS product_name,
         p.sku AS product_sku,
         u.full_name AS performed_by_name
       FROM stock_movements sm
       INNER JOIN products p ON p.id = sm.product_id
       LEFT JOIN users u ON u.id = sm.performed_by
       WHERE sm.id = ?`,
      [movResult.insertId]
    );

    res.status(201).json({
      success: true,
      message: 'Stock updated successfully.',
      data: { movement },
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

/**
 * GET /api/stock/movements
 * Lists stock movements with filters by product, movementType, search, and date range.
 */
async function listMovements(req, res, next) {
  try {
    const productId = req.query.productId ? parsePositiveInt(req.query.productId, 'productId') : null;
    const movementType = req.query.movementType || '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const startDate = req.query.startDate || '';
    const endDate = req.query.endDate || '';
    const limitRaw = req.query.limit ? parsePositiveInt(req.query.limit, 'limit') : 60;
    const limit = Math.min(limitRaw, 200);

    validateDateRange(startDate, endDate);

    const conditions = [];
    const params = [];

    if (productId) {
      conditions.push('sm.product_id = ?');
      params.push(productId);
    }
    if (movementType && ['RESTOCK', 'SALE', 'ADJUSTMENT', 'RETURN'].includes(movementType)) {
      conditions.push('sm.movement_type = ?');
      params.push(movementType);
    }
    if (search) {
      conditions.push('(p.name LIKE ? OR p.sku LIKE ? OR sm.reason LIKE ?)');
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern);
    }
    if (startDate) {
      conditions.push('DATE(sm.created_at) >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('DATE(sm.created_at) <= ?');
      params.push(endDate);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [movements] = await pool.execute(
      `SELECT
         sm.id,
         sm.product_id,
         p.name AS product_name,
         p.sku AS product_sku,
         p.unit,
         sm.movement_type,
         sm.quantity_change,
         sm.previous_quantity,
         sm.new_quantity,
         sm.reference_sale_id,
         st.receipt_number,
         sm.reason,
         sm.performed_by,
         u.full_name AS performed_by_name,
         sm.created_at
       FROM stock_movements sm
       INNER JOIN products p ON p.id = sm.product_id
       LEFT JOIN users u ON u.id = sm.performed_by
       LEFT JOIN sales_transactions st ON st.id = sm.reference_sale_id
       ${whereSql}
       ORDER BY sm.created_at DESC, sm.id DESC
       LIMIT ${limit}`,
      params
    );

    res.json({
      success: true,
      data: { movements },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  adjustStock,
  listMovements,
};
