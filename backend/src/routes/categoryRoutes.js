const express = require('express');
const {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} = require('../controllers/categoryController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateToken);

router.get('/', listCategories);
router.post('/', authorizeRoles('admin', 'manager'), createCategory);
router.put('/:id', authorizeRoles('admin', 'manager'), updateCategory);
router.delete('/:id', authorizeRoles('admin', 'manager'), deleteCategory);

module.exports = router;
