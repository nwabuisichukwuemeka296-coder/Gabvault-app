require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { sslConfig } = require('../config/db');

/**
 * Executes backend/sql/schema.sql to create the gabvault database and tables.
 */
async function setupDatabase() {
  const schemaPath = path.join(__dirname, '..', '..', 'sql', 'schema.sql');
  const rawSql = fs.readFileSync(schemaPath, 'utf8');

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
    ...(sslConfig ? { ssl: sslConfig } : {}),
  });

  try {
    await connection.query(rawSql);
    console.log('GABVAULT database and tables initialized successfully.');
  } finally {
    await connection.end();
  }
}

setupDatabase().catch((err) => {
  console.error('Database setup failed:', err.message);
  process.exit(1);
});
