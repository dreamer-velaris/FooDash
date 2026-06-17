// backend/routes/simulation.routes.js
const express = require('express');
const router  = express.Router();
const ctrl    = require('../controllers/simulation.controller');
const { authenticate, authorizeRoles } = require('../middleware/auth.middleware');

// ── Internal System Engine initialization ───────────────────────────────────
// Triggered when an order transitions to 'out_for_delivery'
router.post('/prepare-route/:orderId',
  authenticate,
  ctrl.prepareRoute
);

// ── Customer / Agent Tracking Viewport ──────────────────────────────────────
// Returns static route_geometry coordinates, restaurant coordinates, and destination vectors
router.get('/route/:orderId',
  authenticate,
  ctrl.getRoute
);

// ── Customer: Interactive Map Sandboxing ────────────────────────────────────
// RESTRICTED: Only the order's buyer should be permitted to manipulate simulation nodes
router.post('/start/:orderId',
  authenticate,
  authorizeRoles('customer'), 
  ctrl.startSimulation
);

// ── Customer: Verification Resend Loop ──────────────────────────────────────
router.post('/resend-otp/:orderId',
  authenticate,
  authorizeRoles('customer'),
  ctrl.resendOtp
);

// ── Driver: Handshake Finalization ──────────────────────────────────────────
// RESTRICTED: Closed to customers. Must be signed by the matching courier record.
router.post('/verify-otp/:orderId',
  authenticate,
  authorizeRoles('delivery_agent'),
  ctrl.verifyOtp
);

// ── Driver/Customer: Approach Vector Fallback ────────────────────────────────
// Real-time hook for populating immediate driver telemetry before WebSocket sync initializes
router.get('/driver-approach/:orderId',
  authenticate,
  ctrl.getDriverApproachPosition
);

module.exports = router;