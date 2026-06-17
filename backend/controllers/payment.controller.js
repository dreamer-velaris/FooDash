const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const { pool } = require('../config/db');
const { getIO } = require('../socket');

// Lazy-load Stripe so missing key gives a clear error message
const getStripe = () => {
  if (!process.env.STRIPE_SECRET_KEY || process.env.STRIPE_SECRET_KEY === 'sk_test_your_stripe_key') {
    throw new Error('STRIPE_SECRET_KEY is not set in your .env file. See README for setup instructions.');
  }
  return require('stripe')(process.env.STRIPE_SECRET_KEY);
};

// POST /api/payments/create-intent
const createPaymentIntent = async (req, res) => {
  try {
    const stripe = getStripe();
    const { order_id } = req.body;

    if (!order_id) {
      return res.status(400).json({ success: false, message: 'order_id is required' });
    }

    const { rows } = await pool.query(
      'SELECT id, total, payment_status, customer_id, order_number FROM orders WHERE id = $1',
      [order_id]
    );

    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const order = rows[0];

    if (order.customer_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    if (order.payment_status === 'paid') {
      return res.status(400).json({ success: false, message: 'Order already paid' });
    }

    const amountInPaise = Math.round(parseFloat(order.total) * 100);

    if (amountInPaise < 50) {
      return res.status(400).json({ success: false, message: 'Order amount too small for card payment' });
    }

    const paymentIntent = await stripe.paymentIntents.create({
      amount:   amountInPaise,
      currency: 'inr',
      automatic_payment_methods: { enabled: true },
      metadata: {
        order_id:     order.id,
        order_number: order.order_number,
        customer_id:  order.customer_id,
      },
    });

    await pool.query(
      'UPDATE orders SET stripe_payment_intent_id = $1 WHERE id = $2',
      [paymentIntent.id, order_id]
    );

    res.json({
      success: true,
      data: {
        clientSecret: paymentIntent.client_secret,
        amount:       order.total,
        orderId:      order.id,
      },
    });
  } catch (err) {
    console.error('Create payment intent error:', err.message);
    res.status(500).json({ success: false, message: err.message || 'Failed to create payment intent' });
  }
};

// POST /api/payments/webhook
const handleWebhook = async (req, res) => {
  let stripe;
  try { stripe = getStripe(); } catch (err) {
    return res.status(500).send(err.message);
  }

  const sig = req.headers['stripe-signature'];

  if (!process.env.STRIPE_WEBHOOK_SECRET || process.env.STRIPE_WEBHOOK_SECRET === 'whsec_your_webhook_secret') {
    // During development without webhook secret, parse body directly
    console.warn('⚠️  STRIPE_WEBHOOK_SECRET not set — skipping signature verification (dev only)');
    try {
      const event = JSON.parse(req.body.toString());
      await processWebhookEvent(event, pool);
    } catch (err) {
      console.error('Webhook parse error:', err);
    }
    return res.json({ received: true });
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error('Webhook signature error:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    await processWebhookEvent(event, pool);
  } catch (err) {
    console.error('Webhook handler error:', err);
    return res.status(500).send('Webhook handler failed');
  }

  res.json({ received: true });
};

async function processWebhookEvent(event, pool) {
  switch (event.type) {
    case 'payment_intent.succeeded': {
      const pi      = event.data.object;
      const orderId = pi.metadata?.order_id;
      if (!orderId) break;

      const { rows } = await pool.query(
        `UPDATE orders
         SET payment_status = 'paid', status = 'confirmed', updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [orderId]
      );

      if (rows.length) {
        await pool.query(
          'INSERT INTO order_status_history (order_id, status, note) VALUES ($1,$2,$3)',
          [orderId, 'confirmed', 'Payment received via Stripe']
        );
        try {
          const io = getIO();
          io.to(`order:${orderId}`).emit('payment_success', { orderId });
          io.to(`customer:${rows[0].customer_id}`).emit('order_confirmed', {
            orderId, orderNumber: rows[0].order_number,
          });
          io.to(`restaurant:${rows[0].restaurant_id}`).emit('new_paid_order', {
            orderId, orderNumber: rows[0].order_number,
          });
        } catch (_) {}
      }
      break;
    }

    case 'payment_intent.payment_failed': {
      const pi      = event.data.object;
      const orderId = pi.metadata?.order_id;
      if (orderId) {
        await pool.query(`UPDATE orders SET payment_status = 'failed' WHERE id = $1`, [orderId]);
      }
      break;
    }
  }
}

// POST /api/payments/refund
const refundPayment = async (req, res) => {
  try {
    const stripe = getStripe();
    const { order_id, reason } = req.body;

    const { rows } = await pool.query('SELECT * FROM orders WHERE id = $1', [order_id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Order not found' });

    const order = rows[0];
    if (order.payment_status !== 'paid') {
      return res.status(400).json({ success: false, message: 'Order has not been paid' });
    }
    if (!order.stripe_payment_intent_id) {
      return res.status(400).json({ success: false, message: 'No Stripe payment found for this order' });
    }

    const pi     = await stripe.paymentIntents.retrieve(order.stripe_payment_intent_id);
    const refund = await stripe.refunds.create({
      payment_intent: pi.id,
      reason: 'requested_by_customer',
    });

    await pool.query(
      `UPDATE orders SET payment_status = 'refunded', status = 'refunded', cancellation_reason = $1 WHERE id = $2`,
      [reason || 'Refund requested', order_id]
    );

    res.json({ success: true, data: { refundId: refund.id, status: refund.status } });
  } catch (err) {
    console.error('Refund error:', err);
    res.status(500).json({ success: false, message: err.message || 'Refund failed' });
  }
};

// GET /api/payments/order/:orderId/status
const getPaymentStatus = async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT payment_status, stripe_payment_intent_id, total FROM orders WHERE id = $1 AND customer_id = $2',
      [req.params.orderId, req.user.id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Order not found' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to get payment status' });
  }
};

module.exports = { createPaymentIntent, handleWebhook, refundPayment, getPaymentStatus };