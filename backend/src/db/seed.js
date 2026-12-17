require('dotenv').config();
const bcrypt = require('bcrypt');
const { pool } = require('../config/db');

/**
 * Seeds initial demo users (admin, manager, staff), categories, products,
 * initial restock movements, and sample sales transactions idempotently.
 */
async function seedDatabase() {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const defaultPasswordHash = await bcrypt.hash('GabVault123!', 10);

    const demoUsers = [
      ['Gabriel Nwosu', 'admin@gabvault.com', defaultPasswordHash, 'admin'],
      ['Amaka Okafor', 'manager@gabvault.com', defaultPasswordHash, 'manager'],
      ['Chidi Eze', 'staff@gabvault.com', defaultPasswordHash, 'staff'],
    ];

    for (const [fullName, email, passwordHash, role] of demoUsers) {
      await conn.execute(
        `INSERT INTO users (full_name, email, password_hash, role)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE full_name = VALUES(full_name), role = VALUES(role)`,
        [fullName, email, passwordHash, role]
      );
    }

    const [[adminUser]] = await conn.execute(
      'SELECT id FROM users WHERE email = ?',
      ['admin@gabvault.com']
    );
    const [[staffUser]] = await conn.execute(
      'SELECT id FROM users WHERE email = ?',
      ['staff@gabvault.com']
    );

    const categories = [
      ['Electronics & Accessories', 'Chargers, cables, audio gear, and smart peripherals'],
      ['Computing & Storage', 'SSDs, flash drives, keyboards, mice, and hubs'],
      ['Office Supplies', 'Notebooks, pens, printer paper, and desk organizers'],
      ['Beverages & Pantry', 'Bottled drinks, coffee, and breakroom essentials'],
      ['Networking Gear', 'Routers, Ethernet cables, switches, and adapters'],
    ];

    for (const [name, description] of categories) {
      await conn.execute(
        `INSERT INTO categories (name, description)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE description = VALUES(description)`,
        [name, description]
      );
    }

    const [catRows] = await conn.execute('SELECT id, name FROM categories');
    const catMap = Object.fromEntries(catRows.map((c) => [c.name, c.id]));

    const products = [
      ['GV-EL-101', 'Anker 65W GaN USB-C Charger', 'Compact fast wall charger with dual USB-C ports', 'Electronics & Accessories', 32500.00, 22000.00, 24, 8, 'pcs'],
      ['GV-EL-102', 'Baseus 20000mAh Power Bank', 'High-capacity portable power bank with PD display', 'Electronics & Accessories', 28000.00, 19500.00, 6, 10, 'pcs'],
      ['GV-EL-103', 'Sony WH-CH520 Wireless Headphones', 'Bluetooth on-ear headphones with 50h battery', 'Electronics & Accessories', 64000.00, 48000.00, 4, 5, 'pcs'],
      ['GV-CP-201', 'Logitech MX Master 3S Mouse', 'Ergonomic wireless mouse with MagSpeed wheel', 'Computing & Storage', 115000.00, 88000.00, 11, 5, 'pcs'],
      ['GV-CP-202', 'SanDisk Extreme 1TB Portable SSD', 'NVMe rugged USB 3.2 external solid state drive', 'Computing & Storage', 142000.00, 112000.00, 3, 6, 'pcs'],
      ['GV-CP-203', 'UGREEN 7-in-1 USB-C Hub', 'HDMI 4K, SD reader, and 100W PD pass-through', 'Computing & Storage', 36000.00, 24500.00, 19, 8, 'pcs'],
      ['GV-OF-301', 'Moleskine Hardcover A5 Notebook', 'Ruled classic notebook, 240 ivory pages', 'Office Supplies', 14500.00, 9000.00, 35, 10, 'pcs'],
      ['GV-OF-302', 'Double A A4 Copy Paper (500 Sheets)', '80gsm bright white multipurpose printer paper', 'Office Supplies', 9500.00, 6800.00, 7, 12, 'ream'],
      ['GV-NT-401', 'TP-Link Archer AX53 Wi-Fi 6 Router', 'Dual-band gigabit wireless router', 'Networking Gear', 89000.00, 67000.00, 9, 4, 'pcs'],
      ['GV-NT-402', 'Cat6 Shielded Patch Cable 5m', 'High-speed gigabit Ethernet LAN cable', 'Networking Gear', 5500.00, 2900.00, 0, 10, 'pcs'],
      ['GV-BV-501', 'Nescafe Gold Espresso Jar 200g', 'Freeze-dried rich soluble Arabica coffee', 'Beverages & Pantry', 16500.00, 11500.00, 16, 6, 'jar'],
    ];

    for (const [sku, name, description, catName, unitPrice, costPrice, stockQty, lowThreshold, unit] of products) {
      const [existing] = await conn.execute('SELECT id FROM products WHERE sku = ?', [sku]);
      if (existing.length === 0) {
        const [res] = await conn.execute(
          `INSERT INTO products
            (sku, name, description, category_id, unit_price, cost_price, stock_quantity, low_stock_threshold, unit, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [sku, name, description, catMap[catName], unitPrice, costPrice, stockQty, lowThreshold, unit, adminUser.id]
        );
        if (stockQty > 0) {
          await conn.execute(
            `INSERT INTO stock_movements
              (product_id, movement_type, quantity_change, previous_quantity, new_quantity, reason, performed_by)
             VALUES (?, 'RESTOCK', ?, 0, ?, 'Initial opening inventory seed', ?)`,
            [res.insertId, stockQty, stockQty, adminUser.id]
          );
        }
      }
    }

    // Seed 3 historical sales if none exist yet
    const [[saleCountRow]] = await conn.execute('SELECT COUNT(*) AS cnt FROM sales_transactions');
    if (saleCountRow.cnt === 0) {
      const [prodRows] = await conn.execute('SELECT id, sku, unit_price, stock_quantity FROM products');
      const prodMap = Object.fromEntries(prodRows.map((p) => [p.sku, p]));

      const sampleSales = [
        {
          receipt: 'GV-2026-0001',
          customer: 'Walk-in Customer',
          method: 'cash',
          daysAgo: 4,
          soldBy: staffUser.id,
          items: [
            { sku: 'GV-EL-101', qty: 2 },
            { sku: 'GV-OF-301', qty: 3 },
          ],
        },
        {
          receipt: 'GV-2026-0002',
          customer: 'Apex Studio Ltd',
          method: 'transfer',
          daysAgo: 2,
          soldBy: adminUser.id,
          items: [
            { sku: 'GV-CP-201', qty: 1 },
            { sku: 'GV-CP-203', qty: 2 },
          ],
        },
        {
          receipt: 'GV-2026-0003',
          customer: 'Zainab Bello',
          method: 'card',
          daysAgo: 0,
          soldBy: staffUser.id,
          items: [
            { sku: 'GV-BV-501', qty: 2 },
            { sku: 'GV-OF-302', qty: 2 },
          ],
        },
      ];

      for (const s of sampleSales) {
        let totalAmount = 0;
        let totalItems = 0;
        for (const item of s.items) {
          const p = prodMap[item.sku];
          totalAmount += Number(p.unit_price) * item.qty;
          totalItems += item.qty;
        }

        const [saleRes] = await conn.execute(
          `INSERT INTO sales_transactions
            (receipt_number, customer_name, payment_method, total_amount, total_items, notes, sold_by, sale_date)
           VALUES (?, ?, ?, ?, ?, 'Sample seeded transaction', ?, DATE_SUB(NOW(), INTERVAL ? DAY))`,
          [s.receipt, s.customer, s.method, totalAmount, totalItems, s.soldBy, s.daysAgo]
        );

        for (const item of s.items) {
          const p = prodMap[item.sku];
          const lineTotal = Number(p.unit_price) * item.qty;
          await conn.execute(
            `INSERT INTO sales_items (sale_id, product_id, quantity, unit_price, line_total)
             VALUES (?, ?, ?, ?, ?)`,
            [saleRes.insertId, p.id, item.qty, p.unit_price, lineTotal]
          );
          const prevQty = p.stock_quantity;
          const newQty = Math.max(0, prevQty - item.qty);
          p.stock_quantity = newQty;
          await conn.execute(
            'UPDATE products SET stock_quantity = ? WHERE id = ?',
            [newQty, p.id]
          );
          await conn.execute(
            `INSERT INTO stock_movements
              (product_id, movement_type, quantity_change, previous_quantity, new_quantity, reference_sale_id, reason, performed_by)
             VALUES (?, 'SALE', ?, ?, ?, ?, ?, ?)`,
            [p.id, -item.qty, prevQty, newQty, saleRes.insertId, `Sale ${s.receipt}`, s.soldBy]
          );
        }
      }
    }

    await conn.commit();
    console.log('GABVAULT seed data applied successfully.');
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
    await pool.end();
  }
}

seedDatabase().catch((err) => {
  console.error('Database seeding failed:', err.message);
  process.exit(1);
});
