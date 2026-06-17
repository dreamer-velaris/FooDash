const express = require('express');
const router = express.Router();
const { createPaymentIntent, handleWebhook, refundPayment, getPaymentStatus } = require('../controllers/payment.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

// Webhook must use raw body (set in server.js before express.json)
router.post('/webhook', handleWebhook);
router.post('/create-intent', authenticate, createPaymentIntent);
router.post('/refund', authenticate, authorize('admin'), refundPayment);
router.get('/order/:orderId/status', authenticate, getPaymentStatus);

module.exports = router;
