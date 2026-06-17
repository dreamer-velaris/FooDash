const express = require('express');
const router = express.Router();
const { getAvailableOrders, getMyDeliveries, acceptOrder, updateLocation, updateAgentStatus, getAgentStats } = require('../controllers/delivery.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

const agentOnly = [authenticate, authorize('delivery_agent')];

router.get('/available-orders', ...agentOnly, getAvailableOrders);
router.get('/my-deliveries', ...agentOnly, getMyDeliveries);
router.post('/orders/:orderId/accept', ...agentOnly, acceptOrder);
router.patch('/location', ...agentOnly, updateLocation);
router.patch('/status', ...agentOnly, updateAgentStatus);
router.get('/stats', ...agentOnly, getAgentStats);

module.exports = router;
