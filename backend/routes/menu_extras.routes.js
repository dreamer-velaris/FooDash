// routes/menu_extras.routes.js
// Mount in server.js:
//   const menuExtrasRoutes = require('./routes/menu_extras.routes');
//   app.use('/api', menuExtrasRoutes);

const express = require('express');
const router  = express.Router();
const ctrl    = require('../controllers/menu_extras.controller');
const { authenticate } = require('../middleware/auth.middleware');

// ── Public (no auth needed — shown to all users browsing menu) ──────────────
router.get('/menu-items/:itemId/options',          ctrl.getItemOptions);
router.get('/menu-items/:itemId/price-comparison', ctrl.getPriceComparison);
router.get('/restaurants/:restaurantId/price-comparison', ctrl.getRestaurantPriceSummary);

// ── Authenticated ────────────────────────────────────────────────────────────
router.get('/users/me/loyalty', authenticate, ctrl.getLoyalty);

module.exports = router;