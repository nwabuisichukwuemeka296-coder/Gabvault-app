require('dotenv').config();
const app = require('./src/app');
const { checkDatabaseConnection } = require('./src/config/db');

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  try {
    await checkDatabaseConnection();
    console.log('Connected to MySQL database successfully.');
  } catch (err) {
    console.warn(`MySQL connection warning: ${err.message}`);
    console.warn('Server will start, but DB endpoints require MySQL running and "npm run db:setup".');
  }

  app.listen(PORT, () => {
    console.log(`GABVAULT backend API listening on http://localhost:${PORT}`);
  });
}

startServer();
