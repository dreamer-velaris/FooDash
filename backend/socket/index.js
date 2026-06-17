// backend/socket/index.js
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

let io;

const initSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:5173',
      credentials: true,
    },
    pingTimeout: 60000,
  });

  // Auth middleware for socket connections
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.split(' ')[1];
      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const { rows } = await pool.query(
        'SELECT id, role, full_name FROM users WHERE id = $1 AND is_active = TRUE',
        [decoded.userId]
      );

      if (!rows.length) {
        return next(new Error('User not found'));
      }

      socket.user = rows[0];
      next();
    } catch (err) {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.user;
    console.log(`Socket connected: ${user.full_name} (${user.role}) - ${socket.id}`);

    // Join personal room
    socket.join(`user:${user.id}`);
    socket.join(`customer:${user.id}`);

    // Role-based rooms
    if (user.role === 'delivery_agent') {
      socket.join('agents');
      socket.join(`agent:${user.id}`);
    }
    if (user.role === 'admin') {
      socket.join('admins');
    }

    // Customer joins order tracking room
    socket.on('track_order', ({ orderId }) => {
      socket.join(`order:${orderId}`);
      console.log(`User ${user.id} tracking order ${orderId}`);
    });

    socket.on('untrack_order', ({ orderId }) => {
      socket.leave(`order:${orderId}`);
    });

    // Restaurant owner joins restaurant room
    socket.on('join_restaurant', async ({ restaurantId }) => {
      if (user.role === 'restaurant_owner' || user.role === 'admin') {
        if (user.role === 'restaurant_owner') {
          const { rows } = await pool.query(
            'SELECT id FROM restaurants WHERE id = $1 AND owner_id = $2',
            [restaurantId, user.id]
          );
          if (!rows.length) return;
        }
        socket.join(`restaurant:${restaurantId}`);
        console.log(`User ${user.id} joined restaurant room ${restaurantId}`);
      }
    });

    // 💡 FIXED: Missing listener that intercepts explicit state adjustments made by the driver
    socket.on('order_status_changed', ({ orderId, status }) => {
      console.log(`Order status change broadcasted: ${orderId} -> ${status}`);
      // Notify tracking customers, administrative panels, and the driver components
      io.to(`order:${orderId}`).emit('order_status_changed', { orderId, status });
    });

    // 💡 FIXED: Missing listener to finalize and close out order channels 
    socket.on('delivery_completed', ({ orderId }) => {
      console.log(`Order closure event received for tracking loop: ${orderId}`);
      io.to(`order:${orderId}`).emit('order_status_changed', { orderId, status: 'delivered' });
    });

    // Agent location updates
    socket.on('update_location', async ({ latitude, longitude }) => {
      if (user.role !== 'delivery_agent') return;
      try {
        // Sync positional coordinates with the profile entity record
        await pool.query(
          'UPDATE delivery_agents SET current_latitude = $1, current_longitude = $2 WHERE user_id = $3',
          [latitude, longitude, user.id]
        );

        // 💡 FIXED: Resolve both possible relational matches (user_id vs delivery_agent_id references)
        // 💡 FIXED: Included 'driver_arrived' so map streams don't break at the customer's door
        const { rows } = await pool.query(
          `SELECT o.id FROM orders o
           LEFT JOIN delivery_agents da ON o.delivery_agent_id = da.id
           WHERE (o.delivery_agent_id = $1 OR da.user_id = $1)
           AND o.status IN ('picked_up', 'out_for_delivery', 'driver_arrived')`,
          [user.id]
        );

        rows.forEach(order => {
          io.to(`order:${order.id}`).emit('agent_location_update', {
            orderId: order.id, 
            latitude, 
            longitude, 
            timestamp: new Date().toISOString(),
          });
        });
      } catch (err) {
        console.error('Location update error:', err);
      }
    });

    socket.on('disconnect', (reason) => {
      console.log(`Socket disconnected: ${user.full_name} - ${reason}`);
    });
  });

  return io;
};

const getIO = () => {
  if (!io) throw new Error('Socket.io not initialized');
  return io;
};

// Helper: send notification to user
const notifyUser = async (userId, notification) => {
  try {
    await pool.query(
      'INSERT INTO notifications (user_id, title, body, type, data) VALUES ($1,$2,$3,$4,$5)',
      [userId, notification.title, notification.body, notification.type, notification.data]
    );
    getIO().to(`user:${userId}`).emit('notification', notification);
  } catch (err) {
    console.error('Notification error:', err);
  }
};

module.exports = { initSocket, getIO, notifyUser };