const { pool } = require('../config/db');
const { validateDateRange } = require('../utils/validators');

/**
 * GET /api/dashboard
 * Returns business performance metrics, sales summaries with date filters,
 * inventory valuations, low-stock alerts, top products, and recent activity.
 */
async function getDashboardSummary(req, res, next) {
  try {
    const startDate = req.query.startDate || '';
    const endDate = req.query.endDate || '';
    validateDateRange(startDate, endDate);

    const dateConditions = [];
    const dateParams = [];
    if (startDate) {
      dateConditions.push('DATE(st.sale_date) >= ?');
      dateParams.push(startDate);
    }
    if (endDate) {
      dateConditions.push('DATE(st.sale_date) <= ?');
      dateParams.push(endDate);
    }
    const salesWhere = dateConditions.length > 0 ? `WHERE ${dateConditions.join(' AND ')}` : '';

    const [[salesStats]] = await pool.execute(
      `SELECT
         COUNT(*) AS total_transactions,
         COALESCE(SUM(st.total_amount), 0) AS total_revenue,
         COALESCE(SUM(st.total_items), 0) AS total_units_sold,
         COALESCE(AVG(st.total_amount), 0) AS avg_order_value,
         COALESCE(MIN(st.total_amount), 0) AS min_order_value,
         COALESCE(MAX(st.total_amount), 0) AS max_order_value
       FROM sales_transactions st
       ${salesWhere}`,
      dateParams
    );

    const [[inventoryStats]] = await pool.execute(
      `SELECT
         COUNT(*) AS total_products,
         COALESCE(SUM(stock_quantity), 0) AS total_stock_units,
         COALESCE(SUM(stock_quantity * unit_price), 0) AS retail_inventory_value,
         COALESCE(SUM(stock_quantity * cost_price), 0) AS cost_inventory_value,
         SUM(CASE WHEN stock_quantity = 0 THEN 1 ELSE 0 END) AS out_of_stock_count,
         SUM(CASE WHEN stock_quantity > 0 AND stock_quantity <= low_stock_threshold THEN 1 ELSE 0 END) AS low_stock_count
       FROM products
       WHERE is_active = 1`
    );

    const [lowStockProducts] = await pool.execute(
      `SELECT
         p.id,
         p.sku,
         p.name,
         p.stock_quantity,
         p.low_stock_threshold,
         p.unit,
         p.unit_price,
         c.name AS category_name
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       WHERE p.is_active = 1 AND p.stock_quantity <= p.low_stock_threshold
       ORDER BY p.stock_quantity ASC, p.name ASC
       LIMIT 10`
    );

    const [topProducts] = await pool.execute(
      `SELECT
         p.id,
         p.sku,
         p.name,
         c.name AS category_name,
         SUM(si.quantity) AS units_sold,
         SUM(si.line_total) AS revenue_generated
       FROM sales_items si
       INNER JOIN sales_transactions st ON st.id = si.sale_id
       INNER JOIN products p ON p.id = si.product_id
       INNER JOIN categories c ON c.id = p.category_id
       ${salesWhere}
       GROUP BY p.id, p.sku, p.name, c.name
       ORDER BY units_sold DESC, revenue_generated DESC
       LIMIT 5`,
      dateParams
    );

    const [dailyTrend] = await pool.execute(
      `SELECT
         DATE_FORMAT(st.sale_date, '%Y-%m-%d') AS sale_day,
         COUNT(*) AS transactions,
         SUM(st.total_amount) AS revenue,
         SUM(st.total_items) AS units_sold
       FROM sales_transactions st
       ${salesWhere}
       GROUP BY DATE_FORMAT(st.sale_date, '%Y-%m-%d')
       ORDER BY sale_day ASC
       LIMIT 31`,
      dateParams
    );

    const [paymentBreakdown] = await pool.execute(
      `SELECT
         st.payment_method,
         COUNT(*) AS transactions,
         SUM(st.total_amount) AS revenue
       FROM sales_transactions st
       ${salesWhere}
       GROUP BY st.payment_method
       ORDER BY revenue DESC`,
      dateParams
    );

    const [recentSales] = await pool.execute(
      `SELECT
         st.id,
         st.receipt_number,
         st.customer_name,
         st.payment_method,
         st.total_amount,
         st.total_items,
         st.sale_date,
         u.full_name AS sold_by_name
       FROM sales_transactions st
       INNER JOIN users u ON u.id = st.sold_by
       ${salesWhere}
       ORDER BY st.sale_date DESC, st.id DESC
       LIMIT 6`,
      dateParams
    );

    const [categorySummary] = await pool.execute(
      `SELECT
         c.id,
         c.name,
         COUNT(p.id) AS product_count,
         COALESCE(SUM(p.stock_quantity), 0) AS total_units,
         COALESCE(SUM(p.stock_quantity * p.unit_price), 0) AS inventory_value
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
       GROUP BY c.id, c.name
       ORDER BY inventory_value DESC`
    );

    res.json({
      success: true,
      data: {
        salesStats,
        inventoryStats,
        lowStockProducts,
        topProducts,
        dailyTrend,
        paymentBreakdown,
        recentSales,
        categorySummary,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getDashboardSummary,
};
