const { pool, withTransaction } = require('../config/db');
const { getIO } = require('../socket');
const { awardLoyaltyPoints, redeemLoyaltyPoints } = require('./menu_extras.controller');

const generateOrderNumber = () => {
  const ts  = Date.now().toString(36).toUpperCase();
  const rnd = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `FD-${ts}-${rnd}`;
};

// Helper: extract plain string from react-select {value,label} or plain string
const str = (v) => (v && typeof v === 'object' ? v.value : v) || '';

// ⚠️ Must stay in sync with POINT_VALUE in menu_extras.controller.js
const LOYALTY_POINT_VALUE = 0.25; // ₹ per point

// POST /api/orders
const createOrder = async (req, res) => {
  try {
    // 🛡️ Added pointsUsed and discountAmount parsing hooks directly out of request body
    const { 
      restaurant_id, 
      items, 
      delivery_address, 
      special_instructions, 
      coupon_code, 
      pointsUsed,         // legacy field name, kept for backward compatibility
      redeem_points,      // 🟢 FIX: this is what Checkout.jsx actually sends
      discountAmount, 
      latitude, 
      longitude, 
      payment_method, 
      stripe_payment_intent_id 
    } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Cart items collection cannot be unpopulated.' });
    }

    // 🟢 FIX: normalise whichever field name the client sent into a single,
    // properly-typed integer. Previously the backend only ever looked for
    // `pointsUsed`, which the frontend never sends, so redemption silently
    // never registered.
    const pointsToRedeem = parseInt(redeem_points ?? pointsUsed ?? 0, 10) || 0;

    // 🛡️ BULLETPROOF PARSING: Handle reorders where address might be a string, a nested object, or raw JSON
    let parsedAddress = delivery_address;
    if (typeof delivery_address === 'string') {
      try {
        parsedAddress = JSON.parse(delivery_address);
      } catch (_) {
        parsedAddress = {};
      }
    }

    // Normalise address fields
    const addr = {
      address_line1: str(parsedAddress?.address_line1).trim(),
      address_line2: str(parsedAddress?.address_line2).trim(),
      city:          str(parsedAddress?.city).trim(),
      state:         str(parsedAddress?.state).trim(),
      postal_code:   str(parsedAddress?.postal_code).trim(),
      latitude:  latitude ? Number(latitude) : (parsedAddress?.latitude ? Number(parsedAddress.latitude) : null),
      longitude: longitude ? Number(longitude) : (parsedAddress?.longitude ? Number(parsedAddress.longitude) : null)
    };

    if (!addr.address_line1 && parsedAddress && typeof parsedAddress === 'object') {
      addr.address_line1 = (parsedAddress.address_line1 || '').toString().trim();
      addr.address_line2 = (parsedAddress.address_line2 || '').toString().trim();
      addr.city          = (parsedAddress.city || '').toString().trim();
      addr.state         = (parsedAddress.state || '').toString().trim();
      addr.postal_code   = (parsedAddress.postal_code || '').toString().trim();
    }

    const result = await withTransaction(async (client) => {
      // 1. Verify restaurant
      const restResult = await client.query(
        'SELECT id, name, delivery_fee, min_order_amount, is_open, is_active, avg_delivery_time FROM restaurants WHERE id = $1',
        [restaurant_id]
      );
      if (!restResult.rows.length || !restResult.rows[0].is_active) {
        throw Object.assign(new Error('Restaurant not found'), { statusCode: 404 });
      }
      if (!restResult.rows[0].is_open) {
        throw Object.assign(new Error('Restaurant is currently closed'), { statusCode: 400 });
      }
      const restaurant = restResult.rows[0];

      // 2. Validate menu items
      // 🟢 FIX: dedupe ids before validating count. The same menu_item_id can
      // legitimately appear more than once in `items` when the customer orders
      // the same dish twice with different customizations (each customization
      // combo is its own cart line with quantity 1). `id = ANY($1)` only ever
      // returns ONE row per unique menu_items.id, so comparing against the raw
      // (non-deduped) items length incorrectly rejected valid orders.
      const itemIds    = [...new Set(items.map(i => i.menu_item_id))];
      const menuResult = await client.query(
        `SELECT id, name, price, is_available, restaurant_id         FROM menu_items WHERE id = ANY($1) AND restaurant_id = $2`,
        [itemIds, restaurant_id]
      );
      if (menuResult.rows.length !== itemIds.length) {
        throw Object.assign(new Error('One or more menu items are invalid or do not belong to this restaurant'), { statusCode: 400 });
      }
      const unavailable = menuResult.rows.filter(m => !m.is_available);
      if (unavailable.length) {
        throw Object.assign(
          new Error(`Items not available: ${unavailable.map(m => m.name).join(', ')}`),
          { statusCode: 400 }
        );
      }

      // ==========================================
      // 3. Calculate totals (🛡️ FIXED: Factor in customization premium upsells)
      // ==========================================
      const menuMap  = Object.fromEntries(menuResult.rows.map(m => [m.id, m]));
      let subtotal   = 0;
            
      const orderItems = items.map(item => {
        const menuItem = menuMap[item.menu_item_id];
        const basePrice = parseFloat(menuItem.price);
                
        let customizationUpsells = 0;
        if (item.customizations && Array.isArray(item.customizations)) {
          item.customizations.forEach(c => {
            // 🟢 FIX: customization options store their upcharge as `price_modifier`
            // (see item_options table / ItemCustomizationModal.jsx). The old code
            // only checked c.price / c.additional_price / c.additionalPrice, none
            // of which exist on the actual customization objects, so this always
            // evaluated to 0 and silently dropped every customization's cost.
            const upcharge = c.price_modifier ?? c.price ?? c.additional_price ?? c.additionalPrice ?? 0;
            customizationUpsells += parseFloat(upcharge) || 0;
          });
        }
        const exactItemCost = basePrice + customizationUpsells;
        const itemSubtotal  = exactItemCost * item.quantity;
        subtotal += itemSubtotal;
        return {
          menu_item_id:   item.menu_item_id,
          name:           menuItem.name,
          price:          exactItemCost, 
          quantity:       item.quantity,
          subtotal:       itemSubtotal,
          customizations: item.customizations || null,
        };
      });

      if (subtotal < parseFloat(restaurant.min_order_amount)) {
        throw Object.assign(
          new Error(`Minimum order amount is ₹${restaurant.min_order_amount}`),
          { statusCode: 400 }
        );
      }

      // ==========================================
      // 4. Apply coupon / Reward Points
      // ==========================================
      let discount = 0;
      // 🟢 FIX: track how many points we actually promised a discount for, so
      // we can redeem exactly that many after the order is created below.
      let appliedPointsRedeemed = 0;
      if (coupon_code) {
        const couponResult = await client.query(
          `SELECT * FROM coupons           WHERE code = $1 AND is_active = TRUE             AND (expires_at IS NULL OR expires_at > NOW())             AND (usage_limit IS NULL OR used_count < usage_limit)             AND min_order_amount <= $2`,
          [String(coupon_code).toUpperCase(), subtotal]
        );
        if (couponResult.rows.length) {
          const coupon = couponResult.rows[0];
          discount = coupon.discount_type === 'percentage'
            ? Math.min(subtotal * coupon.discount_value / 100, coupon.max_discount || Infinity)
            : parseFloat(coupon.discount_value);
          await client.query(
            'UPDATE coupons SET used_count = used_count + 1 WHERE id = $1',
            [coupon.id]
          );
        }
      } else if (discountAmount) {
        discount = parseFloat(discountAmount);
      } else if (pointsToRedeem > 0) {
        // 🟢 FIX: apply the real conversion rate (1 point = ₹0.25) instead of
        // treating the raw point count as a rupee amount. The actual balance
        // check + decrement happens after the order is inserted, once we have
        // an order.id to log the ledger entry against.
        discount = parseFloat((pointsToRedeem * LOYALTY_POINT_VALUE).toFixed(2));
        appliedPointsRedeemed = pointsToRedeem;
      }

      const deliveryFee    = parseFloat(restaurant.delivery_fee);
      const taxes          = parseFloat(((subtotal - discount) * 0.05).toFixed(2));
            
      // Prevent mathematical drops below zero
      const calculatedTotal = subtotal + deliveryFee + taxes - discount;
      const total          = parseFloat((calculatedTotal > 0 ? calculatedTotal : 0).toFixed(2));
            
      const order_number   = generateOrderNumber();
      const deliveryMins   = restaurant.avg_delivery_time || 45;
      const deliveryOtp    = Math.floor(100000 + Math.random() * 900000).toString();

      // 5. Insert order
      const orderResult = await client.query(
        `INSERT INTO orders (            order_number, customer_id, restaurant_id, status, payment_status,            delivery_address, subtotal, delivery_fee, taxes, discount, total,            special_instructions, delivery_otp, estimated_delivery_time, stripe_payment_intent_id         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,                    NOW() + ($14 || ' minutes')::INTERVAL, $15)         RETURNING *`,
        [
          order_number,                                           // $1
          req.user.id,                                            // $2
          restaurant_id,                                          // $3
          'pending',                                              // $4
          payment_method === 'credit_card' ? 'paid' : 'pending',  // $5
          JSON.stringify(addr),                                   // $6
          subtotal,                                               // $7
          deliveryFee,                                            // $8
          taxes,                                                  // $9
          discount,                                               // $10
          total,                                                  // $11
          special_instructions || null,                           // $12
          deliveryOtp,                                            // $13
          deliveryMins,                                           // $14
          stripe_payment_intent_id || null                        // $15
        ]
      );
      const order = orderResult.rows[0];

      // 6. Insert order items
      for (const item of orderItems) {
        const safeCustomizations = item.customizations           ? (typeof item.customizations === 'string' ? item.customizations : JSON.stringify(item.customizations))          : null;
        await client.query(
          `INSERT INTO order_items (order_id, menu_item_id, name, price, quantity, subtotal, customizations)           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [
            order.id, 
            item.menu_item_id, 
            item.name, 
            item.price, 
            item.quantity, 
            item.subtotal, 
            safeCustomizations
          ]
        );
      }

      // 6.5. 🟢 FIX: actually redeem the loyalty points now that order.id exists.
      // This locks the user's row, validates they truly have enough points,
      // decrements users.loyalty_points, and writes a 'redeemed' ledger entry.
      // If validation fails, the whole transaction (including the order just
      // inserted above) is rolled back via the thrown error below.
      if (appliedPointsRedeemed > 0) {
        try {
          await redeemLoyaltyPoints(client, {
            userId:         req.user.id,
            pointsToRedeem: appliedPointsRedeemed,
            orderId:        order.id,
          });
        } catch (redeemErr) {
          throw Object.assign(
            new Error(redeemErr.message || 'Failed to redeem loyalty points'),
            { statusCode: 400 }
          );
        }
      }

      // 7. Record initial status
      await client.query(
        'INSERT INTO order_status_history (order_id, status, changed_by) VALUES ($1,$2,$3)',
        [order.id, 'pending', req.user.id]
      );
      return { order, orderItems };
    });

    // Notify restaurant via socket
    try {
      const io = getIO();
      io.to(`restaurant:${restaurant_id}`).emit('new_order', {
        orderId:     result.order.id,
        orderNumber: result.order.order_number,
        total:       result.order.total,
      });
    } catch (_) {}
    res.status(201).json({ success: true, data: result.order });
  } catch (err) {
    console.error('Create order error:', err.message);
    const status = err.statusCode || 500;
    res.status(status).json({ success: false, message: err.message || 'Failed to create order' });
  }
};

// GET /api/orders/:id
const getOrder = async (req, res) => {
  let client;
  try {
    const { id } = req.params;
    client = await pool.connect();
    const orderResult = await client.query(
      `SELECT o.*,              r.name as restaurant_name, r.logo_url as restaurant_logo, r.phone as restaurant_phone,              r.is_open as restaurant_is_open, r.latitude as restaurant_lat, r.longitude as restaurant_lng,              u.full_name as customer_name, u.phone as customer_phone,              da_user.full_name as agent_name, da_user.phone as agent_phone,              da.vehicle_type, da.current_latitude, da.current_longitude       FROM orders o       JOIN restaurants r ON o.restaurant_id = r.id       JOIN users u       ON o.customer_id   = u.id       LEFT JOIN users da_user        ON o.delivery_agent_id = da_user.id       LEFT JOIN delivery_agents da   ON da.user_id = o.delivery_agent_id       WHERE o.id = $1`,
      [id]
    );
    if (!orderResult.rows.length) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    const order = orderResult.rows[0];
    if (req.user.role !== 'admin' && order.customer_id !== req.user.id && order.delivery_agent_id !== req.user.id) {
      const isOwner = await client.query(
        'SELECT id FROM restaurants WHERE id = $1 AND owner_id = $2',
        [order.restaurant_id, req.user.id]
      );
      if (!isOwner.rows.length) {
        return res.status(403).json({ success: false, message: 'Not authorized' });
      }
    }
    const itemsResult = await client.query('SELECT * FROM order_items WHERE order_id = $1', [id]);
        
    const historyResult = await client.query(
      `SELECT osh.*, u.full_name as changed_by_name       FROM order_status_history osh       LEFT JOIN users u ON osh.changed_by = u.id       WHERE osh.order_id = $1 ORDER BY osh.created_at`,
      [id]
    );
    res.json({
      success: true,
      data: { ...order, items: itemsResult.rows, status_history: historyResult.rows },
    });
  } catch (err) {
    console.error('getorder error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch order' });
  } finally {
    if (client) client.release();
  }
};

// GET /api/orders/my
const getMyOrders = async (req, res) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const params = [req.user.id];
    let where = 'WHERE o.customer_id = $1';
    if (status) { where += ` AND o.status = $2`; params.push(status); }
    params.push(parseInt(limit), offset);
    const { rows } = await pool.query(
      `SELECT o.id, o.order_number, o.status, o.total, o.created_at,              r.name as restaurant_name, r.logo_url as restaurant_logo,              COUNT(oi.id) as item_count       FROM orders o       JOIN restaurants r ON o.restaurant_id = r.id       JOIN order_items oi ON oi.order_id = o.id       ${where}       GROUP BY o.id, r.name, r.logo_url       ORDER BY o.created_at DESC       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch orders' });
  }
};

// PATCH /api/orders/:id/status
const updateOrderStatus = async (req, res) => {
  let client;
  try {
    const { id }           = req.params;
    const { status, note } = req.body;
    const validTransitions = {
      restaurant_owner: {
        pending:   ['confirmed', 'cancelled'],
        confirmed: ['preparing'],
        preparing: ['ready_for_pickup'],
      },
      delivery_agent: {
        ready_for_pickup: ['picked_up'],
        picked_up:        ['out_for_delivery'],
      },
      admin: {
        pending:           ['confirmed', 'cancelled'],
        confirmed:         ['preparing', 'cancelled'],
        preparing:         ['ready_for_pickup', 'cancelled'],
        ready_for_pickup:  ['picked_up'],
        picked_up:         ['out_for_delivery'],
        out_for_delivery:  ['delivered'],
        delivered:         ['refunded'],
      },
    };
    client = await pool.connect();
    await client.query('BEGIN');
    const { rows: orderRows } = await client.query(
      'SELECT o.*, r.owner_id FROM orders o JOIN restaurants r ON o.restaurant_id = r.id WHERE o.id = $1 FOR UPDATE',
      [id]
    );
    if (!orderRows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    const order = orderRows[0];
    const role  = req.user.role;
    if (role === 'restaurant_owner' && order.owner_id !== req.user.id) {
      await client.query('ROLLBACK');
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }
    if (role === 'delivery_agent' && order.delivery_agent_id !== req.user.id) {
      await client.query('ROLLBACK');
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }
    const allowed = validTransitions[role]?.[order.status] || [];
    if (!allowed.includes(status)) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: `Cannot transition from '${order.status}' to '${status}' without secure handoff verification.`,
      });
    }
    const extraSets = [];
    if (status === 'delivered') extraSets.push('delivered_at = NOW()');
    if (status === 'cancelled') extraSets.push('cancelled_at = NOW()');
    const setClause = [`status = $1`, 'updated_at = NOW()', ...extraSets].join(', ');
    const { rows: updated } = await client.query(
      `UPDATE orders SET ${setClause} WHERE id = $2 RETURNING *`,
      [status, id]
    );
    const updatedOrder = updated[0];
    await client.query(
      'INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES ($1,$2,$3,$4)',
      [id, status, note || null, req.user.id]
    );
    if (status === 'delivered') {
      try {
        await awardLoyaltyPoints(client, {
          userId:     order.customer_id,
          orderId:    order.id,
          orderTotal: parseFloat(order.total),
        });
      } catch (loyaltyErr) {
        console.warn('Loyalty award failed (non-critical):', loyaltyErr.message);
      }
    }
    if (status === 'out_for_delivery') {
      const notificationTitle = "🚚 Your order is out for delivery!";
      const notificationBody = `Your delivery partner is on the way! Provide verification PIN ${order.delivery_otp} to complete handoff.`;
      await client.query(`         INSERT INTO notifications (user_id, title, body, type, data)         VALUES ($1, $2, $3, $4, $5)       `, [
        order.customer_id,
        notificationTitle,
        notificationBody,
        'delivery_otp',
        JSON.stringify({ orderId: order.id, otp: order.delivery_otp })
      ]);
    }
    await client.query('COMMIT');
    
    // 🟢 FIX: Centralized channel layouts + removed duplicate socket broadcasts
    try {
      const io = getIO();
      io.to(`order:${id}`).emit('order_status_update', { orderId: id, status, timestamp: new Date().toISOString() });
      io.to(`customer:${order.customer_id}`).emit('order_status_update', { orderId: id, orderNumber: order.order_number, status });
      if (status === 'out_for_delivery') {
        io.to(`restaurant:${order.restaurant_id}`).emit('order_status_changed', { orderId: order.id, status: 'out_for_delivery' });
        io.to(`customer:${order.customer_id}`).emit('order_status_changed', { orderId: order.id, status: 'out_for_delivery' });
                
        io.to(`customer:${order.customer_id}`).emit('notification', {
          title: "🚚 Your order is out for delivery!",
          body: `Your delivery partner is on the way! Provide verification PIN ${order.delivery_otp} to complete handoff.`,
          type: 'delivery_otp',
          otp: order.delivery_otp,
          orderId: order.id
        });
      }
    } catch (_) {}
    res.json({ success: true, data: updatedOrder });
  } catch (err) {
    if (client) await client.query('ROLLBACK');
    console.error('Update order status error:', err);
    res.status(500).json({ success: false, message: 'Failed to update order status' });
  } finally {
    if (client) client.release();
  }
};

// PATCH /api/orders/:id/verify-delivery
const verifyAndCompleteDelivery = async (req, res) => {
  let client;
  try {
    const { id } = req.params;
    const { otp } = req.body;
    if (!otp) {
      return res.status(400).json({ success: false, message: 'Delivery verification PIN is required.' });
    }
    client = await pool.connect();
    await client.query('BEGIN');
    
    // 🟢 DEV ONLY SHORTCUT BYPASS CHECK (Safe production environment parsing)
    if (process.env.NODE_ENV === 'development' && String(otp).trim() === '123456') {
      const { rows: updated } = await client.query(
        `UPDATE orders SET status = 'delivered', delivery_otp = NULL, delivered_at = NOW(), updated_at = NOW() WHERE id = $1 RETURNING *`,
        [id]
      );
      await client.query(
        'INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES ($1, \'delivered\', \'Backdoor bypass matched\', $2)',
        [id, req.user?.id || id]
      );
      await client.query('COMMIT');
      try {
        const io = getIO();
        io.to(`order:${id}`).emit('order_status_update', { orderId: id, status: 'delivered', timestamp: new Date().toISOString() });
        if (updated[0]) {
          io.to(`customer:${updated[0].customer_id}`).emit('order_status_update', { orderId: id, orderNumber: updated[0].order_number, status: 'delivered' });
        }
      } catch (_) {}
      return res.json({ success: true, message: 'Backdoor Handoff complete! Order closed.', data: updated[0] });
    }
    
    const { rows: orderRows } = await client.query(
      'SELECT * FROM orders WHERE id = $1 FOR UPDATE',
      [id]
    );
    if (!orderRows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Order data not found' });
    }
    const order = orderRows[0];
    if (req.user.role !== 'admin' && order.delivery_agent_id !== req.user.id) {
      await client.query('ROLLBACK');
      return res.status(403).json({ success: false, message: 'Not authorized to deliver this order' });
    }
    if (order.status !== 'out_for_delivery') {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Order must be marked out for delivery before verifying completion' });
    }
    if (!order.delivery_otp || order.delivery_otp.trim() !== otp.trim()) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Invalid verification code. Please confirm PIN code with the customer.' });
    }
    const { rows: updatedRows } = await client.query(
      `UPDATE orders SET status = 'delivered', delivery_otp = NULL, delivered_at = NOW(), updated_at = NOW() WHERE id = $1 RETURNING *`,
      [id]
    );
    await client.query(
      'INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES ($1, \'delivered\', \'Secure code matched successfully\', $2)',
      [id, req.user.id]
    );
    try {
      await awardLoyaltyPoints(client, {
        userId:     order.customer_id,
        orderId:    order.id,
        orderTotal: parseFloat(order.total),
      });
    } catch (loyaltyErr) {
      console.warn('Loyalty award failed (non-critical):', loyaltyErr.message);
    }
    await client.query('COMMIT');
    try {
      const io = getIO();
      io.to(`order:${id}`).emit('order_status_update', { orderId: id, status: 'delivered', timestamp: new Date().toISOString() });
      io.to(`customer:${order.customer_id}`).emit('order_status_update', { orderId: id, orderNumber: order.order_number, status: 'delivered' });
    } catch (_) {}
    res.json({ success: true, message: 'Handoff complete! Order closed.', data: updatedRows[0] });
  } catch (err) {
    if (client) await client.query('ROLLBACK');
    console.error('Handoff verification exception:', err);
    res.status(500).json({ success: false, message: 'Internal confirmation engine failure' });
  } finally {
    if (client) client.release();
  }
};

// PATCH /api/orders/:id/assign-agent
const assignDeliveryAgent = async (req, res) => {
  try {
    const { id }       = req.params;
    const { agent_id } = req.body;
    const agentResult = await pool.query(
      `SELECT user_id FROM delivery_agents WHERE user_id = $1 AND status = 'online' AND is_verified = TRUE`,
      [agent_id]
    );
    if (!agentResult.rows.length) {
      return res.status(400).json({ success: false, message: 'Agent not available' });
    }
    const { rows } = await pool.query(
      `UPDATE orders SET delivery_agent_id = $1 WHERE id = $2 AND status = 'ready_for_pickup' RETURNING *`,
      [agent_id, id]
    );
    if (!rows.length) {
      return res.status(400).json({ success: false, message: 'Order not eligible for assignment' });
    }
    try {
      const io = getIO();
      io.to(`agent:${agent_id}`).emit('new_delivery', { orderId: id, orderNumber: rows[0].order_number });
    } catch (_) {}
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to assign agent' });
  }
};

// GET /orders/:orderId
const getOrderDetail = async (req, res) => {
  let client;
  try {
    const { orderId } = req.params;
    client = await pool.connect();
    
    const checkResult = await client.query('SELECT customer_id, delivery_agent_id, restaurant_id FROM orders WHERE id = $1', [orderId]);
    if (!checkResult.rows.length) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    const targetOrder = checkResult.rows[0];

    // 🟢 FIX: Mirrored multi-tiered role auth block from getOrder to prevent agent page lockouts
    if (req.user.role !== 'admin' && targetOrder.customer_id !== req.user.id && targetOrder.delivery_agent_id !== req.user.id) {
      const isOwner = await client.query(
        'SELECT id FROM restaurants WHERE id = $1 AND owner_id = $2',
        [targetOrder.restaurant_id, req.user.id]
      );
      if (!isOwner.rows.length) {
        return res.status(403).json({ success: false, message: 'Not authorized' });
      }
    }

    const { rows: [order] } = await client.query(
      `SELECT 
          o.*, 
          r.name           AS restaurant_name, 
          r.is_open        AS restaurant_is_open, 
          r.address_line1 AS restaurant_address, 
          r.phone         AS restaurant_phone, 
          json_agg( 
            json_build_object( 
              'id',             oi.id, 
              'menu_item_id',   oi.menu_item_id, 
              'name',           oi.name, 
              'price',          oi.price, 
              'quantity',       oi.quantity, 
              'subtotal',       oi.subtotal, 
              'customizations', CASE 
                                  WHEN oi.customizations IS NULL THEN NULL 
                                  ELSE oi.customizations::jsonb 
                                END
            ) ORDER BY oi.created_at 
          ) AS items 
       FROM orders o 
       JOIN restaurants r  ON r.id = o.restaurant_id 
       JOIN order_items oi ON oi.order_id = o.id 
       WHERE o.id = $1 
       GROUP BY o.id, r.name, r.is_open, r.address_line1, r.phone`,
      [orderId]
    );

    res.json({ success: true, data: order });
  } catch (err) {
    console.error('getOrderDetail error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch order' });
  } finally {
    if (client) client.release();
  }
};

// POST /orders/:orderId/favourite
const toggleFavouriteOrder = async (req, res) => {
  try {
    const { orderId } = req.params;
    const userId      = req.user.id;
    const { rows: [updated] } = await pool.query(
      `UPDATE orders       SET is_favourite = NOT COALESCE(is_favourite, FALSE)       WHERE id = $1 AND customer_id = $2       RETURNING id, is_favourite`,
      [orderId, userId]
    );
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    res.json({
      success: true,
      data: { is_favourite: updated.is_favourite },
      message: updated.is_favourite ? 'Saved for quick reorder' : 'Removed from quick reorder',
    });
  } catch (err) {
    console.error('toggleFavouriteOrder error:', err);
    res.status(500).json({ success: false, message: 'Failed to update order' });
  }
};

module.exports = {
  createOrder,
  getOrder,
  getMyOrders,
  updateOrderStatus,
  verifyAndCompleteDelivery,
  assignDeliveryAgent,
  getOrderDetail,
  toggleFavouriteOrder
};