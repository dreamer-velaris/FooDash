//menu.routes.js
const express = require('express');
const router = express.Router();
const { getMenuItems, createMenuItem, updateMenuItem, deleteMenuItem, getCategories, createCategory } = require('../controllers/menu.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const { menuItemValidation } = require('../middleware/validation.middleware');

router.get('/:restaurantId/items', getMenuItems);
router.post('/:restaurantId/items', authenticate, authorize('restaurant_owner', 'admin'), menuItemValidation, createMenuItem);
router.put('/items/:id', authenticate, authorize('restaurant_owner', 'admin'), updateMenuItem);
router.delete('/items/:id', authenticate, authorize('restaurant_owner', 'admin'), deleteMenuItem);
router.get('/:restaurantId/categories', getCategories);
router.post('/:restaurantId/categories', authenticate, authorize('restaurant_owner', 'admin'), createCategory);

module.exports = router;
