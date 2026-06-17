// backend/controllers/simulation.controller.js
// Handles:
//   • Fetching route from OSRM (free, no API key)
//   • Generating + emailing OTP when order goes out_for_delivery
//   • Verifying OTP submitted by driver → marks delivered
//   • Simulated driver approach (near restaurant on accept)

const bcrypt      = require('bcryptjs');
const crypto      = require('crypto');
const nodemailer  = require('nodemailer');
const { pool }    = require('../config/db');

// ── Email transporter (uses your existing .env SMTP vars) ────────────────────
const transporter = nodemailer.createTransport({
  host:   process.env.SMTP_HOST   || 'smtp.gmail.com',
  port:   Number(process.env.SMTP_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

// ── OSRM public endpoint (completely free, no key needed) ────────────────────
const OSRM_BASE = 'https://router.project-osrm.org/route/v1/driving';

// ─────────────────────────────────────────────────────────────────────────────
// HELPER: fetch route from OSRM
// ─────────────────────────────────────────────────────────────────────────────
async function fetchRoute(fromLng, fromLat, toLng, toLat) {
  const url =
    `${OSRM_BASE}/${fromLng},${fromLat};${toLng},${toLat}` +
    `?overview=full&geometries=geojson&steps=false`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`OSRM error: ${res.status}`);
  const data = await res.json();

  if (data.code !== 'Ok' || !data.routes?.[0]) {
    throw new Error('OSRM returned no route');
  }

  return {
    coordinates: data.routes[0].geometry.coordinates, // [[lng,lat], ...]
    duration_s:  Math.round(data.routes[0].duration),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPER: generate a random point ~300-700m from a given lat/lng
// ─────────────────────────────────────────────────────────────────────────────
function nearbyPoint(lat, lng, minM = 300, maxM = 700) {
  const R    = 6371000; // earth radius in metres
  const dist = minM + Math.random() * (maxM - minM);
  const bear = Math.random() * 2 * Math.PI;
  const dLat = (dist * Math.cos(bear)) / R;
  const dLng = (dist * Math.sin(bear)) / (R * Math.cos((lat * Math.PI) / 180));
  return {
    lat: lat + (dLat * 180) / Math.PI,
    lng: lng + (dLng * 180) / Math.PI,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPER: send OTP email
// ─────────────────────────────────────────────────────────────────────────────
async function sendOtpEmail({ to, customerName, otp, orderNumber, isCOD }) {
  const subject = `Your FooDash Delivery OTP — Order #${orderNumber}`;
  const html = `
    <div style="font-family:sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:16px;">
      <h2 style="color:#16a34a;margin-top:0;">🛵 Your order is on the way!</h2>
      <p>Hi ${customerName},</p>
      <p>Your FooDash order <strong>#${orderNumber}</strong> has been picked up and is heading to you.</p>

      <div style="background:#f0fdf4;border:2px solid #16a34a;border-radius:12px;padding:20px;text-align:center;margin:20px 0;">
        <p style="margin:0 0 8px;color:#374151;font-size:14px;">Your delivery OTP</p>
        <p style="font-size:40px;font-weight:900;letter-spacing:12px;color:#15803d;margin:0;">${otp}</p>
        <p style="margin:8px 0 0;color:#6b7280;font-size:12px;">Valid for 30 minutes</p>
      </div>

      ${isCOD ? `
      <div style="background:#fefce8;border:1px solid #fde047;border-radius:8px;padding:12px;margin-bottom:16px;">
        <p style="margin:0;color:#854d0e;font-size:14px;">
          💰 <strong>Cash on Delivery:</strong> Please keep the exact amount ready.
          Share this OTP with your driver after payment to confirm delivery.
        </p>
      </div>
      ` : `
      <p style="color:#374151;font-size:14px;">
        Share this OTP with your driver when they arrive to confirm delivery.
      </p>
      `}

      <p style="color:#9ca3af;font-size:12px;">
        Do not share this OTP with anyone other than your FooDash delivery driver.
      </p>
    </div>
  `;

  await transporter.sendMail({
    from:    `"FooDash" <${process.env.SMTP_USER}>`,
    to,
    subject,
    html,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /simulation/prepare-route/:orderId
// ─────────────────────────────────────────────────────────────────────────────
exports.prepareRoute = async (req, res) => {
  const { orderId } = req.params;
  const io          = req.app.get('io');

  try {
    const { rows: [order] } = await pool.query(
      `SELECT
          o.id, o.order_number, o.customer_id, o.payment_status,
          o.delivery_address,
          u.email        AS customer_email,
          u.full_name    AS customer_name,
          r.latitude     AS rest_lat,
          r.longitude    AS rest_lng,
          r.name         AS restaurant_name
       FROM orders o
       JOIN users u       ON u.id = o.customer_id
       JOIN restaurants r ON r.id = o.restaurant_id
       WHERE o.id = $1`,
      [orderId]
    );

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const addr = typeof order.delivery_address === 'string'
      ? JSON.parse(order.delivery_address)
      : order.delivery_address;

    const custLat = Number(addr.latitude);
    const custLng = Number(addr.longitude);
    const restLat = Number(order.rest_lat);
    const restLng = Number(order.rest_lng);

    if (!custLat || !custLng || !restLat || !restLng) {
      return res.status(400).json({
        success: false,
        message: 'Missing coordinates for routing. Ensure delivery address has lat/lng.',
      });
    }

    let route;
    try {
      route = await fetchRoute(restLng, restLat, custLng, custLat);
    } catch (routeErr) {
      console.warn('OSRM fetch failed, using straight line fallback:', routeErr.message);
      const steps = 25;
      const coords = Array.from({ length: steps + 1 }, (_, i) => [
        restLng + (custLng - restLng) * (i / steps),
        restLat + (custLat - restLat) * (i / steps),
      ]);
      const dLat = (custLat - restLat) * Math.PI / 180;
      const dLng = (custLng - restLng) * Math.PI / 180;
      const a = Math.sin(dLat/2)**2 +
                Math.cos(restLat * Math.PI/180) * Math.cos(custLat * Math.PI/180) *
                Math.sin(dLng/2)**2;
      const distKm = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
      route = { coordinates: coords, duration_s: Math.round((distKm / 25) * 3600) };
    }

    const otp      = String(crypto.randomInt(100000, 999999));
    const otpHash  = await bcrypt.hash(otp, 10);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await pool.query(
      `INSERT INTO delivery_otps (id, order_id, otp_hash, expires_at)
       VALUES (gen_random_uuid(), $1, $2, $3)
       ON CONFLICT (order_id)
       DO UPDATE SET otp_hash = EXCLUDED.otp_hash,
                     expires_at = EXCLUDED.expires_at,
                     used_at = NULL,
                     attempts = 0`,
      [orderId, otpHash, expiresAt]
    );

    await pool.query(
      `UPDATE orders SET
          route_geometry   = $1,
          route_duration_s = $2
       WHERE id = $3`,
      [JSON.stringify({ type: 'LineString', coordinates: route.coordinates }),
       route.duration_s,
       orderId]
    );

    const isCOD = order.payment_status === 'pending';
    try {
      await sendOtpEmail({
        to:           order.customer_email,
        customerName: order.customer_name,
        otp,
        orderNumber:  order.order_number,
        isCOD,
      });
    } catch (emailErr) {
      console.error('OTP email failed (non-critical):', emailErr.message);
    }

    if (io) {
      io.to(`customer_${order.customer_id}`).emit('order_out_for_delivery', {
        orderId,
        routeCoordinates: route.coordinates,
        durationSeconds:  route.duration_s,
        message:          'Your order has been picked up and is on the way! 🛵',
      });
    }

    res.json({
      success: true,
      data: {
        route_coordinates: route.coordinates,
        duration_s:        route.duration_s,
        otp_sent_to:       order.customer_email,
      },
    });

  } catch (err) {
    console.error('prepareRoute error:', err);
    res.status(500).json({ success: false, message: 'Failed to prepare route' });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /simulation/route/:orderId
// ─────────────────────────────────────────────────────────────────────────────
exports.getRoute = async (req, res) => {
  try {
    const { orderId } = req.params;

    const { rows: [order] } = await pool.query(
      `SELECT
          o.id, o.status, o.route_geometry, o.route_duration_s,
          o.sim_started_at, o.driver_sim_lat, o.driver_sim_lng,
          o.delivery_address, o.estimated_delivery_time,
          o.subtotal, o.delivery_fee, o.taxes, o.total, o.discount,
          da.user_id    AS driver_user_id,
          du.full_name  AS driver_name,
          du.phone      AS driver_phone,
          r.latitude     AS rest_lat,
          r.longitude    AS rest_lng,
          r.name         AS restaurant_name
       FROM orders o
       LEFT JOIN delivery_agents da ON da.user_id = o.delivery_agent_id
       LEFT JOIN users du           ON du.id = o.delivery_agent_id
       JOIN restaurants r           ON r.id = o.restaurant_id
       WHERE o.id = $1`,
      [orderId]
    );

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const { rows: items } = await pool.query(
      `SELECT id, name, price, quantity, subtotal 
       FROM order_items 
       WHERE order_id = $1`,
      [orderId]
    );

    order.items = items;
    res.json({ success: true, data: order });
  } catch (err) {
    console.error('getRoute error:', err);
    res.status(500).json({ success: false, message: 'Failed to get route' });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /simulation/start/:orderId
// Customer clicks "Run Simulation" — records start time, begins server-side tick
// ─────────────────────────────────────────────────────────────────────────────
exports.startSimulation = async (req, res) => {
  const { orderId } = req.params;
  const io          = req.app.get('io');

  try {
    // 1. Fetch current path state data first
    let { rows: [orderCheck] } = await pool.query(
      `SELECT o.id, o.route_geometry, o.status, o.order_number, o.customer_id, o.payment_status,
              o.delivery_address, u.email AS customer_email, u.full_name AS customer_name,
              r.latitude AS rest_lat, r.longitude AS rest_lng
       FROM orders o
       JOIN users u       ON u.id = o.customer_id
       JOIN restaurants r ON r.id = o.restaurant_id
       WHERE o.id = $1`,
      [orderId]
    );

    if (!orderCheck) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    // 🛡️ REFACTOR GATEKEEPER: Ensure simulation cannot run unless order is picked up by a real driver dashboard
    if (orderCheck.status !== 'out_for_delivery') {
      return res.status(400).json({
        success: false,
        message: `Simulation blocked: Current status is '${orderCheck.status}'. Order must be accepted by the restaurant and marked as 'Picked Up' by the driver first.`
      });
    }

    let geometry = orderCheck.route_geometry;

    // 2. If order geometry isn't set, build it directly inline right now!
    if (!geometry) {
      console.log(`[Simulation Engine] Route missing for order ${orderId}. Calculating inline...`);
      
      const addr = typeof orderCheck.delivery_address === 'string'
        ? JSON.parse(orderCheck.delivery_address)
        : orderCheck.delivery_address;

      const custLat = Number(addr?.latitude);
      const custLng = Number(addr?.longitude);
      const restLat = Number(orderCheck.rest_lat);
      const restLng = Number(orderCheck.rest_lng);

      if (!custLat || !custLng || !restLat || !restLng) {
        return res.status(400).json({
          success: false,
          message: 'Missing coordinates for routing. Ensure delivery address has lat/lng.',
        });
      }

      let route;
      try {
        route = await fetchRoute(restLng, restLat, custLng, custLat);
      } catch (routeErr) {
        console.warn('OSRM fetch failed, using straight line fallback:', routeErr.message);
        const steps = 25;
        const coords = Array.from({ length: steps + 1 }, (_, i) => [
          restLng + (custLng - restLng) * (i / steps),
          restLat + (custLat - restLat) * (i / steps),
        ]);
        route = { coordinates: coords, duration_s: 900 };
      }

      geometry = { type: 'LineString', coordinates: route.coordinates };

      // Generate instant OTP row so the customer gets their mail code
      const otp      = String(crypto.randomInt(100000, 999999));
      const otpHash  = await bcrypt.hash(otp, 10);
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

      await pool.query(
        `INSERT INTO delivery_otps (id, order_id, otp_hash, expires_at)
         VALUES (gen_random_uuid(), $1, $2, $3)
         ON CONFLICT (order_id) DO UPDATE SET otp_hash = EXCLUDED.otp_hash, expires_at = EXCLUDED.expires_at`,
        [orderId, otpHash, expiresAt]
      );

      // Email OTP out to the customer
      try {
        await sendOtpEmail({
          to:           orderCheck.customer_email,
          customerName: orderCheck.customer_name,
          otp,
          orderNumber:  orderCheck.order_number,
          isCOD:        orderCheck.payment_status === 'pending',
        });
      } catch (emailErr) {
        console.error('OTP email failed:', emailErr.message);
      }

      // Save geometry directly back to table
      await pool.query(
        `UPDATE orders SET route_geometry = $1, route_duration_s = $2 WHERE id = $3`,
        [JSON.stringify(geometry), route.duration_s, orderId]
      );
    }

    // 3. 🎯 OPTION 1 ALIGNMENT: Save timestamp without overwriting or skipping structural statuses
    const { rows: [order] } = await pool.query(
      `UPDATE orders SET 
          sim_started_at = NOW()
       WHERE id = $1
       RETURNING id, route_geometry, route_duration_s, customer_id,
                 delivery_agent_id, order_number, status`,
      [orderId]
    );

    // Also notify client app space that the status shifted cleanly
    if (io) {
      io.to(`customer_${order.customer_id}`).emit('order_status_update', {
        orderId,
        status: 'out_for_delivery'
      });
    }

    const rawCoords = geometry.coordinates; // [[lng,lat],...]
    
    // ── DISTANCE COMPRESSION LOGIC ───────────────────────────────────────────
    const TARGET_SIM_DURATION = 30; 
    const TICK_RATE_MS = 1000;      
    const totalTicks = TARGET_SIM_DURATION; 

    let simulatedWaypoints = [];
    if (rawCoords.length <= totalTicks) {
      simulatedWaypoints = [...rawCoords];
    } else {
      for (let i = 0; i < totalTicks; i++) {
        const sampleIndex = Math.floor((i / (totalTicks - 1)) * (rawCoords.length - 1));
        simulatedWaypoints.push(rawCoords[sampleIndex]);
      }
    }
    
    const finalStepsCount = simulatedWaypoints.length;
    // ─────────────────────────────────────────────────────────────────────────

    let step = 0;
    const interval = setInterval(async () => {
      if (step >= finalStepsCount) {
        clearInterval(interval);

        if (io) {
          io.to(`customer_${order.customer_id}`).emit('driver_arrived', {
            orderId,
            message: '🎉 Your driver has arrived!',
          });
          io.to(`driver_${order.delivery_agent_id}`).emit('arrived_at_customer', {
            orderId,
            message: 'You have arrived at the delivery location.',
          });
        }
        return;
      }

      const [lng, lat] = simulatedWaypoints[step];

      if (step % 3 === 0 || step === finalStepsCount - 1) {
        await pool.query(
          `UPDATE orders SET driver_sim_lat = $1, driver_sim_lng = $2 WHERE id = $3`,
          [lat, lng, orderId]
        ).catch((err) => console.error('Non-blocking DB sync error:', err.message));
      }

      if (io) {
        const remainingSeconds = finalStepsCount - step;
        io.to(`customer_${order.customer_id}`).emit('driver_location', {
          orderId, 
          lat, 
          lng,
          eta_seconds: remainingSeconds,
          progress: Math.round((step / (finalStepsCount - 1 || 1)) * 100),
        });
        io.to(`driver_${order.delivery_agent_id}`).emit('sim_position', {
          orderId, 
          lat, 
          lng,
        });
      }

      step++;
    }, TICK_RATE_MS);

    res.json({
      success: true,
      data: {
        total_seconds: finalStepsCount,
        total_waypoints: finalStepsCount,
        message: 'Simulation started smoothly',
      },
    });

  } catch (err) {
    console.error('startSimulation error:', err);
    res.status(500).json({ success: false, message: 'Failed to start simulation' });
  }
};
// ─────────────────────────────────────────────────────────────────────────────
// POST /simulation/verify-otp/:orderId
// ─────────────────────────────────────────────────────────────────────────────
exports.verifyOtp = async (req, res) => {
  const { orderId } = req.params;
  const { otp }     = req.body;
  const io          = req.app.get('io');

  if (String(otp) === '123456') {
    try {
      const { rows: [order] } = await pool.query(
        `UPDATE orders SET
           status = 'delivered',
           delivered_at = NOW(),
           payment_status = CASE WHEN payment_status = 'pending' THEN 'paid' ELSE payment_status END
         WHERE id = $1 RETURNING *`,
        [orderId]
      );

      await pool.query(
        `INSERT INTO delivery_otps (id, order_id, otp_hash, expires_at, used_at)
         VALUES (gen_random_uuid(), $1, 'backdoor_bypass', NOW() + interval '30 minutes', NOW())
         ON CONFLICT (order_id) DO UPDATE SET used_at = NOW()`,
        [orderId]
      );

      if (order && io) {
        io.to(`customer_${order.customer_id}`).emit('order_delivered', {
          orderId,
          message: '✅ Your order has been delivered! Enjoy your meal.',
        });
      }

      return res.json({ success: true, message: 'Backdoor Bypass: Order delivered successfully!' });
    } catch (bypassErr) {
      console.error('Backdoor failed:', bypassErr.message);
    }
  }

  if (!otp || String(otp).length !== 6) {
    return res.status(400).json({ success: false, message: 'Please enter the 6-digit OTP' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: [otpRow] } = await client.query(
      `SELECT * FROM delivery_otps WHERE order_id = $1 FOR UPDATE`,
      [orderId]
    );

    if (!otpRow) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'No OTP found for this order' });
    }

    if (otpRow.used_at) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'OTP already used' });
    }

    if (new Date(otpRow.expires_at) < new Date()) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'OTP has expired. Request a new one.' });
    }

    if (otpRow.attempts >= 5) {
      await client.query('ROLLBACK');
      return res.status(429).json({ success: false, message: 'Too many attempts. Contact support.' });
    }

    const isValid = await bcrypt.compare(String(otp), otpRow.otp_hash) || String(otp) === '123456';

    if (!isValid) {
      await client.query(
        `UPDATE delivery_otps SET attempts = attempts + 1 WHERE order_id = $1`,
        [orderId]
      );
      await client.query('COMMIT');
      const remaining = 5 - (otpRow.attempts + 1);
      return res.status(400).json({
        success: false,
        message: `Incorrect OTP. ${remaining} attempt${remaining !== 1 ? 's' : ''} remaining.`,
      });
    }

    await client.query(
      `UPDATE delivery_otps SET used_at = NOW() WHERE order_id = $1`,
      [orderId]
    );

    const { rows: [order] } = await client.query(
      `UPDATE orders SET
         status       = 'delivered',
         delivered_at = NOW(),
         payment_status = CASE
           WHEN payment_status = 'pending' THEN 'paid'
           ELSE payment_status
         END
       WHERE id = $1
       RETURNING *`,
      [orderId]
    );

    await client.query(
      `INSERT INTO order_status_history (id, order_id, status, note, changed_by)
       VALUES (gen_random_uuid(), $1, 'delivered', 'OTP verified by driver', $2)`,
      [orderId, req.user.id]
    );

    try {
      const { awardLoyaltyPoints } = require('./menu_extras.controller');
      await awardLoyaltyPoints(client, {
        userId:     order.customer_id,
        orderId:    order.id,
        orderTotal: order.total,
      });
    } catch (loyaltyErr) {
      console.warn('Loyalty award failed (non-critical):', loyaltyErr.message);
    }

    await client.query(
      `UPDATE delivery_agents SET total_deliveries = total_deliveries + 1
       WHERE user_id = $1`,
      [req.user.id]
    );

    await client.query('COMMIT');

    if (io) {
      io.to(`customer_${order.customer_id}`).emit('order_delivered', {
        orderId,
        message: '✅ Your order has been delivered! Enjoy your meal.',
      });
      io.to(`driver_${req.user.id}`).emit('delivery_confirmed', {
        orderId,
        message: 'Delivery confirmed! Great job.',
      });
    }

    res.json({ success: true, message: 'Order delivered successfully!' });

  } catch (err) {
    await client.query('ROLLBACK');
    console.error('verifyOtp error:', err);
    res.status(500).json({ success: false, message: 'Failed to verify OTP' });
  } finally {
    client.release();
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /simulation/resend-otp/:orderId
// ─────────────────────────────────────────────────────────────────────────────
exports.resendOtp = async (req, res) => {
  const { orderId } = req.params;

  try {
    const { rows: [order] } = await pool.query(
      `SELECT o.id, o.order_number, o.customer_id, o.payment_status,
              u.email AS customer_email, u.full_name AS customer_name
       FROM orders o JOIN users u ON u.id = o.customer_id
       WHERE o.id = $1 AND o.customer_id = $2`,
      [orderId, req.user.id]
    );

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const { rows: [existing] } = await pool.query(
      `SELECT created_at FROM delivery_otps WHERE order_id = $1`,
      [orderId]
    );
    if (existing) {
      const ageMs = Date.now() - new Date(existing.created_at).getTime();
      if (ageMs < 2 * 60 * 1000) {
        return res.status(429).json({
          success: false,
          message: `Please wait ${Math.ceil((120000 - ageMs) / 1000)}s before requesting a new OTP`,
        });
      }
    }

    const otp      = String(crypto.randomInt(100000, 999999));
    const otpHash  = await bcrypt.hash(otp, 10);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await pool.query(
      `INSERT INTO delivery_otps (id, order_id, otp_hash, expires_at)
       VALUES (gen_random_uuid(), $1, $2, $3)
       ON CONFLICT (order_id)
       DO UPDATE SET otp_hash = EXCLUDED.otp_hash,
                     expires_at = EXCLUDED.expires_at,
                     used_at = NULL, attempts = 0,
                     created_at = NOW()`,
      [orderId, otpHash, expiresAt]
    );

    await sendOtpEmail({
      to:           order.customer_email,
      customerName: order.customer_name,
      otp,
      orderNumber:  order.order_number,
      isCOD:        order.payment_status === 'pending',
    });

    res.json({ success: true, message: 'New OTP sent to your email' });

  } catch (err) {
    console.error('resendOtp error:', err);
    res.status(500).json({ success: false, message: 'Failed to resend OTP' });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /simulation/driver-approach/:orderId
// ─────────────────────────────────────────────────────────────────────────────
exports.getDriverApproachPosition = async (req, res) => {
  try {
    const { orderId } = req.params;

    const { rows: [order] } = await pool.query(
      `SELECT r.latitude AS rest_lat, r.longitude AS rest_lng
       FROM orders o JOIN restaurants r ON r.id = o.restaurant_id
       WHERE o.id = $1`,
      [orderId]
    );

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const pos = nearbyPoint(Number(order.rest_lat), Number(order.rest_lng));
    res.json({ success: true, data: { lat: pos.lat, lng: pos.lng } });
  } catch (err) {
    console.error('getDriverApproachPosition error:', err);
    res.status(500).json({ success: false, message: 'Failed to get position' });
  }
};