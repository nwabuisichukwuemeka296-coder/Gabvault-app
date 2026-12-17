const express = require('express');
const { adjustStock, listMovements } = require('../controllers/stockController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateToken);

router.get('/movements', listMovements);
router.post('/adjust', authorizeRoles('admin', 'manager'), adjustStock);

module.exports = router;
