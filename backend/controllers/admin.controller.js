const { pool } = require('../config/db');

// GET /api/admin/dashboard
const getDashboard = async (req, res) => {
  try {
    const [ordersResult, revenueResult, usersResult, restaurantsResult] = await Promise.all([
      pool.query(`
        SELECT
          COUNT(*) as total_orders,
          COUNT(*) FILTER (WHERE created_at::date = CURRENT_DATE) as today_orders,
          COUNT(*) FILTER (WHERE status = 'delivered') as completed_orders,
          COUNT(*) FILTER (WHERE status = 'cancelled') as cancelled_orders,
          COUNT(*) FILTER (WHERE status IN ('pending','confirmed','preparing','ready_for_pickup','picked_up','out_for_delivery')) as active_orders
        FROM orders
      `),
      pool.query(`
        SELECT
          COALESCE(SUM(total) FILTER (WHERE payment_status = 'paid'), 0) as total_revenue,
          COALESCE(SUM(total) FILTER (WHERE payment_status = 'paid' AND created_at::date = CURRENT_DATE), 0) as today_revenue,
          COALESCE(SUM(total) FILTER (WHERE payment_status = 'paid' AND created_at > NOW() - INTERVAL '30 days'), 0) as monthly_revenue
        FROM orders
      `),
      pool.query(`
        SELECT
          COUNT(*) as total_users,
          COUNT(*) FILTER (WHERE role = 'customer') as customers,
          COUNT(*) FILTER (WHERE role = 'restaurant_owner') as restaurant_owners,
          COUNT(*) FILTER (WHERE role = 'delivery_agent') as delivery_agents,
          COUNT(*) FILTER (WHERE created_at::date = CURRENT_DATE) as new_today
        FROM users
      `),
      pool.query(`
        SELECT COUNT(*) as total,
               COUNT(*) FILTER (WHERE is_active = TRUE) as active,
               COUNT(*) FILTER (WHERE is_open = TRUE) as open_now
        FROM restaurants
      `),
    ]);

    // Recent orders
    const { rows: recentOrders } = await pool.query(`
      SELECT o.id, o.order_number, o.status, o.total, o.created_at,
             r.name as restaurant_name, u.full_name as customer_name
      FROM orders o
      JOIN restaurants r ON o.restaurant_id = r.id
      JOIN users u ON o.customer_id = u.id
      ORDER BY o.created_at DESC LIMIT 10
    `);

    // Revenue chart - last 7 days
    const { rows: revenueChart } = await pool.query(`
      SELECT DATE(created_at) as date,
             COALESCE(SUM(total) FILTER (WHERE payment_status = 'paid'), 0) as revenue,
             COUNT(*) as orders
      FROM orders
      WHERE created_at > NOW() - INTERVAL '7 days'
      GROUP BY DATE(created_at)
      ORDER BY date
    `);

    res.json({
      success: true,
      data: {
        orders: ordersResult.rows[0],
        revenue: revenueResult.rows[0],
        users: usersResult.rows[0],
        restaurants: restaurantsResult.rows[0],
        recentOrders,
        revenueChart,
      },
    });
  } catch (err) {
    console.error('Admin dashboard error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch dashboard' });
  }
};

// GET /api/admin/users
const getUsers = async (req, res) => {
  try {
    const { role, search, page = 1, limit = 20, is_active } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const params = [];
    const conditions = [];
    let i = 1;

    if (role) { conditions.push(`role = $${i++}`); params.push(role); }
    if (search) {
      conditions.push(`(LOWER(full_name) LIKE $${i} OR LOWER(email) LIKE $${i})`);
      params.push(`%${search.toLowerCase()}%`);
      i++;
    }
    if (is_active !== undefined) { conditions.push(`is_active = $${i++}`); params.push(is_active === 'true'); }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    params.push(parseInt(limit), offset);
    const { rows } = await pool.query(
      `SELECT id, email, full_name, phone, role, is_active, created_at, avatar_url
       FROM users ${where} ORDER BY created_at DESC LIMIT $${i} OFFSET $${i+1}`,
      params
    );

    const countResult = await pool.query(
      `SELECT COUNT(*) FROM users ${where}`,
      params.slice(0, -2)
    );

    res.json({
      success: true,
      data: {
        users: rows,
        total: parseInt(countResult.rows[0].count),
        page: parseInt(page),
        limit: parseInt(limit),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch users' });
  }
};

// PATCH /api/admin/users/:id
const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { is_active, role } = req.body;

    const updates = [];
    const params = [];
    let i = 1;

    if (is_active !== undefined) { updates.push(`is_active = $${i++}`); params.push(is_active); }
    if (role) { updates.push(`role = $${i++}`); params.push(role); }

    if (!updates.length) {
      return res.status(400).json({ success: false, message: 'No updates provided' });
    }

    params.push(id);
    const { rows } = await pool.query(
      `UPDATE users SET ${updates.join(', ')} WHERE id = $${i} RETURNING id, email, full_name, role, is_active`,
      params
    );

    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update user' });
  }
};

// GET /api/admin/restaurants
const getRestaurants = async (req, res) => {
  try {
    const { is_active, page = 1, limit = 20 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const params = [];
    const conditions = [];

    if (is_active !== undefined) {
      conditions.push(`r.is_active = $1`);
      params.push(is_active === 'true');
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    params.push(parseInt(limit), offset);
    const { rows } = await pool.query(
      `SELECT r.*, u.full_name as owner_name, u.email as owner_email,
              COUNT(o.id) as total_orders
       FROM restaurants r
       JOIN users u ON r.owner_id = u.id
       LEFT JOIN orders o ON o.restaurant_id = r.id
       ${where}
       GROUP BY r.id, u.full_name, u.email
       ORDER BY r.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch restaurants' });
  }
};

// PATCH /api/admin/restaurants/:id
const updateRestaurant = async (req, res) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;

    const { rows } = await pool.query(
      'UPDATE restaurants SET is_active = $1 WHERE id = $2 RETURNING *',
      [is_active, id]
    );

    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update restaurant' });
  }
};

// GET /api/admin/orders
const getOrders = async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const params = [];
    let where = '';

    if (status) {
      where = 'WHERE o.status = $1';
      params.push(status);
    }

    params.push(parseInt(limit), offset);

    const { rows } = await pool.query(
      `SELECT o.id, o.order_number, o.status, o.payment_status, o.total, o.created_at,
              r.name as restaurant_name, u.full_name as customer_name,
              da.full_name as agent_name
       FROM orders o
       JOIN restaurants r ON o.restaurant_id = r.id
       JOIN users u ON o.customer_id = u.id
       LEFT JOIN users da ON o.delivery_agent_id = da.id
       ${where}
       ORDER BY o.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch orders' });
  }
};

// POST /api/admin/coupons
const createCoupon = async (req, res) => {
  try {
    const {
      code, description, discount_type, discount_value,
      min_order_amount, max_discount, usage_limit, expires_at
    } = req.body;

    const { rows } = await pool.query(
      `INSERT INTO coupons (code, description, discount_type, discount_value,
        min_order_amount, max_discount, usage_limit, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [code.toUpperCase(), description, discount_type || 'percentage', discount_value,
       min_order_amount || 0, max_discount, usage_limit, expires_at]
    );

    res.status(201).json({ success: true, data: rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ success: false, message: 'Coupon code already exists' });
    }
    res.status(500).json({ success: false, message: 'Failed to create coupon' });
  }
};

// POST /api/admin/agents/:id/verify
const verifyAgent = async (req, res) => {
  try {
    const { id } = req.params;
    const { rows } = await pool.query(
      `UPDATE delivery_agents SET is_verified = TRUE WHERE user_id = $1 RETURNING *`,
      [id]
    );
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Agent not found' });
    }
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to verify agent' });
  }
};

module.exports = {
  getDashboard, getUsers, updateUser,
  getRestaurants, updateRestaurant, getOrders,
  createCoupon, verifyAgent,
};
