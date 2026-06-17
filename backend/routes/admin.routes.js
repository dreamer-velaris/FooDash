const express = require('express');
const router = express.Router();
const { getDashboard, getUsers, updateUser, getRestaurants, updateRestaurant, getOrders, createCoupon, verifyAgent } = require('../controllers/admin.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

const adminOnly = [authenticate, authorize('admin')];

router.get('/dashboard', ...adminOnly, getDashboard);
router.get('/users', ...adminOnly, getUsers);
router.patch('/users/:id', ...adminOnly, updateUser);
router.get('/restaurants', ...adminOnly, getRestaurants);
router.patch('/restaurants/:id', ...adminOnly, updateRestaurant);
router.get('/orders', ...adminOnly, getOrders);
router.post('/coupons', ...adminOnly, createCoupon);
router.post('/agents/:id/verify', ...adminOnly, verifyAgent);

module.exports = router;
