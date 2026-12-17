const mysql = require('mysql2/promise');

const sslConfig =
  process.env.DB_SSL === 'true'
    ? { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' }
    : undefined;

const dbConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'gabvault',
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || 5,
  queueLimit: 0,
  enableKeepAlive: true,
  decimalNumbers: true,
  ...(sslConfig ? { ssl: sslConfig } : {}),
};

const pool = mysql.createPool(dbConfig);

/**
 * Verifies MySQL connectivity on startup without crashing the process if
 * the database has not been initialized yet.
 */
async function checkDatabaseConnection() {
  const connection = await pool.getConnection();
  try {
    await connection.ping();
    return true;
  } finally {
    connection.release();
  }
}

module.exports = {
  pool,
  dbConfig,
  sslConfig,
  checkDatabaseConnection,
};
