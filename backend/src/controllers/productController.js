const { pool } = require('../config/db');
const { AppError } = require('../utils/errors');
const {
  parsePositiveInt,
  parseNonNegativeInt,
  parseNonNegativeNumber,
  requireNonEmptyString,
} = require('../utils/validators');

const SORT_MAP = {
  newest: 'p.created_at DESC',
  name: 'p.name ASC',
  price_asc: 'p.unit_price ASC',
  price_desc: 'p.unit_price DESC',
  stock_asc: 'p.stock_quantity ASC',
  stock_desc: 'p.stock_quantity DESC',
};

/**
 * GET /api/products
 * Supports search (name/sku/description), category filter, stockStatus filter, sorting, and pagination.
 */
async function listProducts(req, res, next) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const categoryId = req.query.categoryId ? parsePositiveInt(req.query.categoryId, 'categoryId') : null;
    const stockStatus = req.query.stockStatus || 'all';
    const includeInactive = req.query.includeInactive === 'true';
    const sortBy = SORT_MAP[req.query.sortBy] ? req.query.sortBy : 'newest';

    const page = req.query.page ? parsePositiveInt(req.query.page, 'page') : 1;
    const limitRaw = req.query.limit ? parsePositiveInt(req.query.limit, 'limit') : 50;
    const limit = Math.min(limitRaw, 100);
    const offset = (page - 1) * limit;

    const conditions = [];
    const params = [];

    if (!includeInactive) {
      conditions.push('p.is_active = 1');
    }

    if (search) {
      conditions.push('(p.name LIKE ? OR p.sku LIKE ? OR p.description LIKE ?)');
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern);
    }

    if (categoryId) {
      conditions.push('p.category_id = ?');
      params.push(categoryId);
    }

    if (stockStatus === 'out') {
      conditions.push('p.stock_quantity = 0');
    } else if (stockStatus === 'low') {
      conditions.push('p.stock_quantity > 0 AND p.stock_quantity <= p.low_stock_threshold');
    } else if (stockStatus === 'low_or_out') {
      conditions.push('p.stock_quantity <= p.low_stock_threshold');
    } else if (stockStatus === 'in') {
      conditions.push('p.stock_quantity > p.low_stock_threshold');
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const orderSql = SORT_MAP[sortBy];

    const [[countRow]] = await pool.execute(
      `SELECT COUNT(*) AS total FROM products p ${whereSql}`,
      params
    );

    const [products] = await pool.execute(
      `SELECT
         p.id,
         p.sku,
         p.name,
         p.description,
         p.category_id,
         c.name AS category_name,
         p.unit_price,
         p.cost_price,
         p.stock_quantity,
         p.low_stock_threshold,
         p.unit,
         p.is_active,
         p.created_at,
         p.updated_at,
         CASE
           WHEN p.stock_quantity = 0 THEN 'OUT_OF_STOCK'
           WHEN p.stock_quantity <= p.low_stock_threshold THEN 'LOW_STOCK'
           ELSE 'IN_STOCK'
         END AS stock_status
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ${limit} OFFSET ${offset}`,
      params
    );

    res.json({
      success: true,
      data: {
        products,
        pagination: {
          total: countRow.total,
          page,
          limit,
          totalPages: Math.max(1, Math.ceil(countRow.total / limit)),
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/products/:id
 */
async function getProductById(req, res, next) {
  try {
    const productId = parsePositiveInt(req.params.id, 'Product ID');

    const [rows] = await pool.execute(
      `SELECT
         p.*,
         c.name AS category_name,
         u.full_name AS created_by_name
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       LEFT JOIN users u ON u.id = p.created_by
       WHERE p.id = ?
       LIMIT 1`,
      [productId]
    );

    if (rows.length === 0) {
      throw new AppError('Product not found.', 404);
    }

    const [movements] = await pool.execute(
      `SELECT
         sm.*,
         u.full_name AS performed_by_name
       FROM stock_movements sm
       LEFT JOIN users u ON u.id = sm.performed_by
       WHERE sm.product_id = ?
       ORDER BY sm.created_at DESC
       LIMIT 15`,
      [productId]
    );

    res.json({
      success: true,
      data: {
        product: rows[0],
        recentMovements: movements,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/products
 */
async function createProduct(req, res, next) {
  const conn = await pool.getConnection();
  try {
    const {
      sku,
      name,
      description,
      categoryId,
      unitPrice,
      costPrice = 0,
      stockQuantity = 0,
      lowStockThreshold = 10,
      unit = 'pcs',
    } = req.body;

    const errors = {};
    const skuErr = requireNonEmptyString(sku, 'SKU', 64);
    if (skuErr) errors.sku = skuErr;

    const nameErr = requireNonEmptyString(name, 'Product name', 160);
    if (nameErr) errors.name = nameErr;

    if (!categoryId) errors.categoryId = 'Category is required.';
    if (unitPrice === undefined || unitPrice === '') errors.unitPrice = 'Unit price is required.';

    if (Object.keys(errors).length > 0) {
      throw new AppError('Validation failed. Please check the highlighted fields.', 400, errors);
    }

    const parsedCategoryId = parsePositiveInt(categoryId, 'Category');
    const parsedUnitPrice = parseNonNegativeNumber(unitPrice, 'Unit price');
    const parsedCostPrice = parseNonNegativeNumber(costPrice, 'Cost price');
    const parsedStockQty = parseNonNegativeInt(stockQuantity, 'Stock quantity');
    const parsedThreshold = parseNonNegativeInt(lowStockThreshold, 'Low-stock threshold');
    const cleanUnit = typeof unit === 'string' && unit.trim() ? unit.trim().slice(0, 32) : 'pcs';

    await conn.beginTransaction();

    const [catRows] = await conn.execute('SELECT id FROM categories WHERE id = ? LIMIT 1', [parsedCategoryId]);
    if (catRows.length === 0) {
      throw new AppError('Selected category does not exist.', 400, { categoryId: 'Invalid category.' });
    }

    const [result] = await conn.execute(
      `INSERT INTO products
        (sku, name, description, category_id, unit_price, cost_price, stock_quantity, low_stock_threshold, unit, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        sku.trim().toUpperCase(),
        name.trim(),
        typeof description === 'string' ? description.trim() : null,
        parsedCategoryId,
        parsedUnitPrice,
        parsedCostPrice,
        parsedStockQty,
        parsedThreshold,
        cleanUnit,
        req.user.id,
      ]
    );

    if (parsedStockQty > 0) {
      await conn.execute(
        `INSERT INTO stock_movements
          (product_id, movement_type, quantity_change, previous_quantity, new_quantity, reason, performed_by)
         VALUES (?, 'RESTOCK', ?, 0, ?, 'Initial stock on product creation', ?)`,
        [result.insertId, parsedStockQty, parsedStockQty, req.user.id]
      );
    }

    await conn.commit();

    const [[product]] = await pool.execute(
      `SELECT p.*, c.name AS category_name
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       WHERE p.id = ?`,
      [result.insertId]
    );

    res.status(201).json({
      success: true,
      message: 'Product created successfully.',
      data: { product },
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

/**
 * PUT /api/products/:id
 * Updates product attributes. If stockQuantity changes directly, records an ADJUSTMENT movement.
 */
async function updateProduct(req, res, next) {
  const conn = await pool.getConnection();
  try {
    const productId = parsePositiveInt(req.params.id, 'Product ID');
    const {
      sku,
      name,
      description,
      categoryId,
      unitPrice,
      costPrice,
      stockQuantity,
      lowStockThreshold,
      unit,
      isActive,
    } = req.body;

    await conn.beginTransaction();

    const [existingRows] = await conn.execute(
      'SELECT * FROM products WHERE id = ? FOR UPDATE',
      [productId]
    );
    if (existingRows.length === 0) {
      throw new AppError('Product not found.', 404);
    }
    const existing = existingRows[0];

    const nextSku = sku !== undefined ? sku.trim().toUpperCase() : existing.sku;
    const nextName = name !== undefined ? name.trim() : existing.name;
    if (!nextSku) throw new AppError('SKU cannot be empty.', 400);
    if (!nextName) throw new AppError('Product name cannot be empty.', 400);

    const nextCategoryId = categoryId !== undefined ? parsePositiveInt(categoryId, 'Category') : existing.category_id;
    const nextUnitPrice = unitPrice !== undefined ? parseNonNegativeNumber(unitPrice, 'Unit price') : existing.unit_price;
    const nextCostPrice = costPrice !== undefined ? parseNonNegativeNumber(costPrice, 'Cost price') : existing.cost_price;
    const nextStockQty = stockQuantity !== undefined ? parseNonNegativeInt(stockQuantity, 'Stock quantity') : existing.stock_quantity;
    const nextThreshold = lowStockThreshold !== undefined ? parseNonNegativeInt(lowStockThreshold, 'Low-stock threshold') : existing.low_stock_threshold;
    const nextUnit = unit !== undefined && typeof unit === 'string' && unit.trim() ? unit.trim().slice(0, 32) : existing.unit;
    const nextDesc = description !== undefined ? (typeof description === 'string' ? description.trim() : null) : existing.description;
    const nextActive = isActive !== undefined ? (isActive ? 1 : 0) : existing.is_active;

    await conn.execute(
      `UPDATE products
       SET sku = ?, name = ?, description = ?, category_id = ?,
           unit_price = ?, cost_price = ?, stock_quantity = ?,
           low_stock_threshold = ?, unit = ?, is_active = ?
       WHERE id = ?`,
      [
        nextSku,
        nextName,
        nextDesc,
        nextCategoryId,
        nextUnitPrice,
        nextCostPrice,
        nextStockQty,
        nextThreshold,
        nextUnit,
        nextActive,
        productId,
      ]
    );

    const stockDiff = nextStockQty - existing.stock_quantity;
    if (stockDiff !== 0) {
      await conn.execute(
        `INSERT INTO stock_movements
          (product_id, movement_type, quantity_change, previous_quantity, new_quantity, reason, performed_by)
         VALUES (?, 'ADJUSTMENT', ?, ?, ?, 'Stock updated via product edit', ?)`,
        [productId, stockDiff, existing.stock_quantity, nextStockQty, req.user.id]
      );
    }

    await conn.commit();

    const [[product]] = await pool.execute(
      `SELECT p.*, c.name AS category_name
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       WHERE p.id = ?`,
      [productId]
    );

    res.json({
      success: true,
      message: 'Product updated successfully.',
      data: { product },
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

/**
 * DELETE /api/products/:id
 */
async function deleteProduct(req, res, next) {
  try {
    const productId = parsePositiveInt(req.params.id, 'Product ID');
    const archive = req.query.archive === 'true';

    const [existing] = await pool.execute('SELECT id FROM products WHERE id = ?', [productId]);
    if (existing.length === 0) {
      throw new AppError('Product not found.', 404);
    }

    if (archive) {
      await pool.execute('UPDATE products SET is_active = 0 WHERE id = ?', [productId]);
      return res.json({
        success: true,
        message: 'Product archived successfully.',
      });
    }

    const [[salesUsage]] = await pool.execute(
      'SELECT COUNT(*) AS cnt FROM sales_items WHERE product_id = ?',
      [productId]
    );
    if (salesUsage.cnt > 0) {
      throw new AppError(
        'Cannot permanently delete a product with recorded sales history. Archive it instead to preserve receipts.',
        409
      );
    }

    await pool.execute('DELETE FROM products WHERE id = ?', [productId]);
    res.json({
      success: true,
      message: 'Product deleted successfully.',
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
};
