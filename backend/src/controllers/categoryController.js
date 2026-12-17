const { pool } = require('../config/db');
const { AppError } = require('../utils/errors');
const { parsePositiveInt, requireNonEmptyString } = require('../utils/validators');

/**
 * GET /api/categories
 * Lists categories with product counts and total stock units via LEFT JOIN.
 */
async function listCategories(req, res, next) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const params = [];
    let whereClause = '';

    if (search) {
      whereClause = 'WHERE c.name LIKE ? OR c.description LIKE ?';
      const pattern = `%${search}%`;
      params.push(pattern, pattern);
    }

    const [rows] = await pool.execute(
      `SELECT
         c.id,
         c.name,
         c.description,
         c.created_at,
         c.updated_at,
         COUNT(p.id) AS product_count,
         COALESCE(SUM(p.stock_quantity), 0) AS total_units
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
       ${whereClause}
       GROUP BY c.id
       ORDER BY c.name ASC`,
      params
    );

    res.json({
      success: true,
      data: { categories: rows },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/categories
 */
async function createCategory(req, res, next) {
  try {
    const { name, description } = req.body;
    const nameErr = requireNonEmptyString(name, 'Category name', 100);
    if (nameErr) {
      throw new AppError(nameErr, 400, { name: nameErr });
    }

    const desc = typeof description === 'string' ? description.trim().slice(0, 255) : null;
    const [result] = await pool.execute(
      'INSERT INTO categories (name, description) VALUES (?, ?)',
      [name.trim(), desc || null]
    );

    const [[category]] = await pool.execute(
      'SELECT * FROM categories WHERE id = ?',
      [result.insertId]
    );

    res.status(201).json({
      success: true,
      message: 'Category created successfully.',
      data: { category },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/categories/:id
 */
async function updateCategory(req, res, next) {
  try {
    const categoryId = parsePositiveInt(req.params.id, 'Category ID');
    const { name, description } = req.body;

    const nameErr = requireNonEmptyString(name, 'Category name', 100);
    if (nameErr) {
      throw new AppError(nameErr, 400, { name: nameErr });
    }

    const [existing] = await pool.execute('SELECT id FROM categories WHERE id = ?', [categoryId]);
    if (existing.length === 0) {
      throw new AppError('Category not found.', 404);
    }

    const desc = typeof description === 'string' ? description.trim().slice(0, 255) : null;
    await pool.execute(
      'UPDATE categories SET name = ?, description = ? WHERE id = ?',
      [name.trim(), desc || null, categoryId]
    );

    const [[category]] = await pool.execute('SELECT * FROM categories WHERE id = ?', [categoryId]);
    res.json({
      success: true,
      message: 'Category updated successfully.',
      data: { category },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/categories/:id
 */
async function deleteCategory(req, res, next) {
  try {
    const categoryId = parsePositiveInt(req.params.id, 'Category ID');

    const [existing] = await pool.execute('SELECT id FROM categories WHERE id = ?', [categoryId]);
    if (existing.length === 0) {
      throw new AppError('Category not found.', 404);
    }

    const [[usage]] = await pool.execute(
      'SELECT COUNT(*) AS product_count FROM products WHERE category_id = ?',
      [categoryId]
    );
    if (usage.product_count > 0) {
      throw new AppError(
        `Cannot delete category because ${usage.product_count} product(s) belong to it. Reassign or remove those products first.`,
        409
      );
    }

    await pool.execute('DELETE FROM categories WHERE id = ?', [categoryId]);
    res.json({
      success: true,
      message: 'Category deleted successfully.',
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
