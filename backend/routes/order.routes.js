const express = require('express');
const router  = express.Router();
const {
  createOrder, 
  getOrder, 
  getMyOrders, 
  updateOrderStatus, 
  verifyAndCompleteDelivery, // ➕ IMPORT THE NEW OTP VERIFICATION HANDLER
  assignDeliveryAgent,
  getOrderDetail,
  toggleFavouriteOrder
} = require('../controllers/order.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const { createOrderValidation } = require('../middleware/validation.middleware');

// Place order (Any authenticated user can request checkouts)
router.post('/',                    authenticate, createOrderValidation, createOrder);
router.get('/my',                   authenticate, getMyOrders);
router.get('/:id',                  authenticate, getOrder);
router.patch('/:id/status',         authenticate, updateOrderStatus);

// ➕ NEW SECURE PIPELINE METHOD: Verify 6-Digit Code Handoff
router.patch('/:id/verify-delivery', authenticate, authorize('delivery_agent', 'admin'), verifyAndCompleteDelivery);

// Management & Quick Reorder Actions
router.patch('/:id/assign-agent',   authenticate, authorize('admin'), assignDeliveryAgent);
router.get ('/:orderId',           authenticate, getOrderDetail);
router.post('/:orderId/favourite',  authenticate, toggleFavouriteOrder);

module.exports = router;