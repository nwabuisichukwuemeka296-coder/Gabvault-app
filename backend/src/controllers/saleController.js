const { pool } = require('../config/db');
const { AppError } = require('../utils/errors');
const { parsePositiveInt, validateDateRange } = require('../utils/validators');

const VALID_PAYMENT_METHODS = ['cash', 'card', 'transfer'];

function generateReceiptNumber() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `GV-${y}${m}${d}-${rand}`;
}

/**
 * POST /api/sales
 * Records a sale transaction, creates sales_items, automatically deducts product stock,
 * and logs SALE entries in stock_movements inside a single atomic MySQL transaction.
 */
async function createSale(req, res, next) {
  const conn = await pool.getConnection();
  try {
    const { items, customerName, paymentMethod = 'cash', notes } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      throw new AppError('Please add at least one product to record a sale.', 400);
    }

    if (!VALID_PAYMENT_METHODS.includes(paymentMethod)) {
      throw new AppError(`Payment method must be one of: ${VALID_PAYMENT_METHODS.join(', ')}.`, 400);
    }

    // Merge duplicate productIds in the cart cleanly
    const mergedMap = new Map();
    for (const rawItem of items) {
      const productId = parsePositiveInt(rawItem.productId, 'Product ID');
      const quantity = parsePositiveInt(rawItem.quantity, 'Quantity');
      mergedMap.set(productId, (mergedMap.get(productId) || 0) + quantity);
    }

    await conn.beginTransaction();

    const verifiedLines = [];
    let totalAmount = 0;
    let totalItems = 0;

    for (const [productId, quantity] of mergedMap.entries()) {
      const [rows] = await conn.execute(
        'SELECT id, sku, name, unit_price, stock_quantity, is_active FROM products WHERE id = ? FOR UPDATE',
        [productId]
      );

      if (rows.length === 0 || !rows[0].is_active) {
        throw new AppError(`Product #${productId} is unavailable or inactive.`, 404);
      }

      const product = rows[0];
      if (product.stock_quantity < quantity) {
        throw new AppError(
          `Insufficient stock for "${product.name}". Available: ${product.stock_quantity}, requested: ${quantity}.`,
          400
        );
      }

      const unitPrice = Number(product.unit_price);
      const lineTotal = Number((unitPrice * quantity).toFixed(2));
      totalAmount = Number((totalAmount + lineTotal).toFixed(2));
      totalItems += quantity;

      verifiedLines.push({
        productId: product.id,
        name: product.name,
        sku: product.sku,
        quantity,
        unitPrice,
        lineTotal,
        previousStock: product.stock_quantity,
        newStock: product.stock_quantity - quantity,
      });
    }

    const receiptNumber = generateReceiptNumber();
    const cleanCustomer =
      typeof customerName === 'string' && customerName.trim()
        ? customerName.trim().slice(0, 120)
        : 'Walk-in Customer';
    const cleanNotes =
      typeof notes === 'string' && notes.trim() ? notes.trim().slice(0, 255) : null;

    const [saleResult] = await conn.execute(
      `INSERT INTO sales_transactions
        (receipt_number, customer_name, payment_method, total_amount, total_items, notes, sold_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [receiptNumber, cleanCustomer, paymentMethod, totalAmount, totalItems, cleanNotes, req.user.id]
    );

    const saleId = saleResult.insertId;

    for (const line of verifiedLines) {
      await conn.execute(
        `INSERT INTO sales_items (sale_id, product_id, quantity, unit_price, line_total)
         VALUES (?, ?, ?, ?, ?)`,
        [saleId, line.productId, line.quantity, line.unitPrice, line.lineTotal]
      );

      await conn.execute(
        'UPDATE products SET stock_quantity = ? WHERE id = ?',
        [line.newStock, line.productId]
      );

      await conn.execute(
        `INSERT INTO stock_movements
          (product_id, movement_type, quantity_change, previous_quantity, new_quantity, reference_sale_id, reason, performed_by)
         VALUES (?, 'SALE', ?, ?, ?, ?, ?, ?)`,
        [
          line.productId,
          -line.quantity,
          line.previousStock,
          line.newStock,
          saleId,
          `Sale ${receiptNumber}`,
          req.user.id,
        ]
      );
    }

    await conn.commit();

    const [[saleHeader]] = await pool.execute(
      `SELECT st.*, u.full_name AS sold_by_name
       FROM sales_transactions st
       INNER JOIN users u ON u.id = st.sold_by
       WHERE st.id = ?`,
      [saleId]
    );

    const [saleItems] = await pool.execute(
      `SELECT si.*, p.name AS product_name, p.sku AS product_sku, p.unit
       FROM sales_items si
       INNER JOIN products p ON p.id = si.product_id
       WHERE si.sale_id = ?`,
      [saleId]
    );

    res.status(201).json({
      success: true,
      message: `Sale ${receiptNumber} recorded and inventory updated.`,
      data: {
        sale: {
          ...saleHeader,
          items: saleItems,
        },
      },
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

/**
 * GET /api/sales
 * Lists sales transactions with date filters, payment method, search, and aggregate summary totals.
 */
async function listSales(req, res, next) {
  try {
    const startDate = req.query.startDate || '';
    const endDate = req.query.endDate || '';
    const paymentMethod = req.query.paymentMethod || '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const page = req.query.page ? parsePositiveInt(req.query.page, 'page') : 1;
    const limitRaw = req.query.limit ? parsePositiveInt(req.query.limit, 'limit') : 30;
    const limit = Math.min(limitRaw, 100);
    const offset = (page - 1) * limit;

    validateDateRange(startDate, endDate);

    const conditions = [];
    const params = [];

    if (startDate) {
      conditions.push('DATE(st.sale_date) >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('DATE(st.sale_date) <= ?');
      params.push(endDate);
    }
    if (paymentMethod && VALID_PAYMENT_METHODS.includes(paymentMethod)) {
      conditions.push('st.payment_method = ?');
      params.push(paymentMethod);
    }
    if (search) {
      conditions.push('(st.receipt_number LIKE ? OR st.customer_name LIKE ? OR u.full_name LIKE ?)');
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [[summary]] = await pool.execute(
      `SELECT
         COUNT(*) AS transaction_count,
         COALESCE(SUM(st.total_amount), 0) AS total_revenue,
         COALESCE(SUM(st.total_items), 0) AS total_units_sold,
         COALESCE(AVG(st.total_amount), 0) AS average_sale,
         COALESCE(MIN(st.total_amount), 0) AS min_sale,
         COALESCE(MAX(st.total_amount), 0) AS max_sale
       FROM sales_transactions st
       INNER JOIN users u ON u.id = st.sold_by
       ${whereSql}`,
      params
    );

    const [sales] = await pool.execute(
      `SELECT
         st.id,
         st.receipt_number,
         st.customer_name,
         st.payment_method,
         st.total_amount,
         st.total_items,
         st.notes,
         st.sold_by,
         u.full_name AS sold_by_name,
         st.sale_date,
         st.created_at
       FROM sales_transactions st
       INNER JOIN users u ON u.id = st.sold_by
       ${whereSql}
       ORDER BY st.sale_date DESC, st.id DESC
       LIMIT ${limit} OFFSET ${offset}`,
      params
    );

    res.json({
      success: true,
      data: {
        sales,
        summary,
        pagination: {
          total: summary.transaction_count,
          page,
          limit,
          totalPages: Math.max(1, Math.ceil(summary.transaction_count / limit)),
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/sales/:id
 * Retrieves a single sale transaction along with its line items.
 */
async function getSaleById(req, res, next) {
  try {
    const saleId = parsePositiveInt(req.params.id, 'Sale ID');

    const [headerRows] = await pool.execute(
      `SELECT st.*, u.full_name AS sold_by_name, u.email AS sold_by_email
       FROM sales_transactions st
       INNER JOIN users u ON u.id = st.sold_by
       WHERE st.id = ?
       LIMIT 1`,
      [saleId]
    );

    if (headerRows.length === 0) {
      throw new AppError('Sale transaction not found.', 404);
    }

    const [items] = await pool.execute(
      `SELECT
         si.id,
         si.product_id,
         p.sku AS product_sku,
         p.name AS product_name,
         p.unit,
         c.name AS category_name,
         si.quantity,
         si.unit_price,
         si.line_total
       FROM sales_items si
       INNER JOIN products p ON p.id = si.product_id
       INNER JOIN categories c ON c.id = p.category_id
       WHERE si.sale_id = ?
       ORDER BY si.id ASC`,
      [saleId]
    );

    res.json({
      success: true,
      data: {
        sale: {
          ...headerRows[0],
          items,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createSale,
  listSales,
  getSaleById,
};
