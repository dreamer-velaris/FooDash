const { pool } = require('../config/db');
const { getIO } = require('../socket');

// GET /api/delivery/available-orders - Orders ready for pickup near agent
const getAvailableOrders = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT o.id, o.order_number, o.total, o.delivery_address, o.created_at, o.status,
              r.name as restaurant_name, r.address_line1 as restaurant_address,
              r.city as restaurant_city, r.latitude as restaurant_lat, r.longitude as restaurant_lng
       FROM orders o
       JOIN restaurants r ON o.restaurant_id = r.id
       WHERE o.delivery_agent_id IS NULL
         AND o.status = 'ready_for_pickup'::text::order_status -- 🎯 Exact match for your valid DB enum
       ORDER BY o.created_at ASC`,
      []
    );

    res.json({ success: true, data: rows });
  } catch (err) {
    console.error("Pool Retrieval Crash:", err);
    res.status(500).json({ success: false, message: 'Failed to fetch available orders' });
  }
};

// GET /api/delivery/my-deliveries - Agent's current and past deliveries
const getMyDeliveries = async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let query = `
      SELECT o.id, o.order_number, o.status, o.total, o.delivery_address, o.created_at, o.delivered_at,
             r.name as restaurant_name, r.address_line1 as restaurant_address,
             u.full_name as customer_name, u.phone as customer_phone
      FROM orders o
      JOIN restaurants r ON o.restaurant_id = r.id
      JOIN users u ON o.customer_id = u.id
      WHERE o.delivery_agent_id = $1
    `;
    const params = [req.user.id];

    if (status) {
      query += ` AND o.status = $2`;
      params.push(status);
    }

    query += ` ORDER BY o.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(parseInt(limit), offset);

    const { rows } = await pool.query(query, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch deliveries' });
  }
};

// POST /api/delivery/orders/:orderId/accept - Agent accepts an order
const acceptOrder = async (req, res) => {
  try {
    const { orderId } = req.params;

    // Verify agent is online and order is available
    const agentResult = await pool.query(
      'SELECT status FROM delivery_agents WHERE user_id = $1',
      [req.user.id]
    );

    if (!agentResult.rows.length || agentResult.rows[0].status !== 'online') {
      return res.status(400).json({ success: false, message: 'You must be online to accept orders' });
    }

    const { rows } = await pool.query(
      `UPDATE orders SET delivery_agent_id = $1
       WHERE id = $2 AND status = 'ready_for_pickup' AND delivery_agent_id IS NULL
       RETURNING *`,
      [req.user.id, orderId]
    );

    if (!rows.length) {
      return res.status(400).json({ success: false, message: 'Order no longer available' });
    }

    // Set agent as busy
    await pool.query(
      `UPDATE delivery_agents SET status = 'busy' WHERE user_id = $1`,
      [req.user.id]
    );

    await pool.query(
      'INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES ($1,$2,$3,$4)',
      [orderId, 'ready_for_pickup', 'Delivery agent assigned', req.user.id]
    );

    const io = getIO();
    io.to(`order:${orderId}`).emit('agent_assigned', {
      orderId,
      agentId: req.user.id,
      agentName: req.user.full_name,
    });

    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to accept order' });
  }
};

// PATCH /api/delivery/location - Update agent's location
const updateLocation = async (req, res) => {
  try {
    const { latitude, longitude } = req.body;

    if (!latitude || !longitude) {
      return res.status(400).json({ success: false, message: 'Latitude and longitude required' });
    }

    await pool.query(
      'UPDATE delivery_agents SET current_latitude = $1, current_longitude = $2 WHERE user_id = $3',
      [latitude, longitude, req.user.id]
    );

    // Find active order for this agent and emit location update
    const { rows } = await pool.query(
      `SELECT id, customer_id FROM orders WHERE delivery_agent_id = $1
       AND status IN ('picked_up', 'out_for_delivery')`,
      [req.user.id]
    );

    if (rows.length) {
      const io = getIO();
      rows.forEach(order => {
        io.to(`order:${order.id}`).emit('agent_location_update', {
          orderId: order.id,
          latitude,
          longitude,
          timestamp: new Date().toISOString(),
        });
      });
    }

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update location' });
  }
};

// PATCH /api/delivery/status - Toggle agent online/offline
const updateAgentStatus = async (req, res) => {
  try {
    const { status } = req.body;

    if (!['online', 'offline'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status parameter' });
    }

    // 1. Try updating the agent status assuming the record exists
    // Added type casting ::agent_status here just to be perfectly uniform
    let { rows } = await pool.query(
      `UPDATE delivery_agents SET status = $1::agent_status WHERE user_id = $2
       AND (status != 'busy'::agent_status OR $1::agent_status = 'online'::agent_status)
       RETURNING *`,
      [status, req.user.id]
    );

    // 2. SELF-HEALING: If no row exists yet for this user profile, create it right now!
    if (!rows.length) {
      const checkBusy = await pool.query('SELECT status FROM delivery_agents WHERE user_id = $1', [req.user.id]);
      
      if (checkBusy.rows.length && checkBusy.rows[0].status === 'busy') {
        return res.status(400).json({
          success: false,
          message: 'Cannot go offline while on an active delivery run',
        });
      }

      console.log(`[Driver Setup] Auto-provisioning ghost driver profile row for User ID: ${req.user.id}`);
      
      // Explicitly cast $2 to your custom PostgreSQL enum type (agent_status)
      const createProfileResult = await pool.query(
        `INSERT INTO delivery_agents (user_id, status)
         VALUES ($1, $2::agent_status) 
         RETURNING *`,
        [req.user.id, status]
      );
      rows = createProfileResult.rows;
    }

    res.json({ success: true, data: { status: rows[0].status } });
  } catch (err) {
    console.error("=================== SQL ERROR LOG ===================");
    console.error("Message:", err.message);
    console.error("Detail:", err.detail);
    console.error("=====================================================");
    res.status(500).json({ success: false, message: `Database error: ${err.message}` });
  }
};

// GET /api/delivery/stats - Agent earnings & stats
const getAgentStats = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'delivered') as total_deliveries,
         COUNT(*) FILTER (WHERE status = 'delivered' AND created_at > NOW() - INTERVAL '30 days') as monthly_deliveries,
         COUNT(*) FILTER (WHERE status = 'delivered' AND created_at::date = CURRENT_DATE) as today_deliveries,
         COALESCE(SUM(delivery_fee) FILTER (WHERE status = 'delivered'), 0) as total_earnings,
         COALESCE(SUM(delivery_fee) FILTER (WHERE status = 'delivered' AND created_at > NOW() - INTERVAL '30 days'), 0) as monthly_earnings,
         COALESCE(SUM(delivery_fee) FILTER (WHERE status = 'delivered' AND created_at::date = CURRENT_DATE), 0) as today_earnings
       FROM orders WHERE delivery_agent_id = $1`,
      [req.user.id]
    );

    const agentResult = await pool.query(
      'SELECT avg_rating, total_deliveries, status FROM delivery_agents WHERE user_id = $1',
      [req.user.id]
    );

    // Spread safely fallback if agentResult array row object turns up completely empty
    const agentProfileData = agentResult.rows.length 
      ? agentResult.rows[0] 
      : { avg_rating: "5.0", total_deliveries: 0, status: "offline" };

    res.json({
      success: true,
      data: { ...rows[0], ...agentProfileData },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch stats' });
  }
};

module.exports = {
  getAvailableOrders, getMyDeliveries, acceptOrder,
  updateLocation, updateAgentStatus, getAgentStats,
};