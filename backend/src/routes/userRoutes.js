const express = require('express');
const { listUsers, updateUser } = require('../controllers/userController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateToken, authorizeRoles('admin'));

router.get('/', listUsers);
router.patch('/:id', updateUser);

module.exports = router;
