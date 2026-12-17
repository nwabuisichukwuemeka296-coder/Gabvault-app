const express = require('express');
const { createSale, listSales, getSaleById } = require('../controllers/saleController');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateToken);

router.get('/', listSales);
router.get('/:id', getSaleById);
router.post('/', createSale);

module.exports = router;
