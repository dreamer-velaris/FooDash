// backend/controllers/menu_extras.controller.js
// Handles:
//   • Item option groups + options (customizations)
//   • Price comparisons
//   • Loyalty points

const { pool } = require('../config/db');

// ─────────────────────────────────────────────────────────────────────────────
// CUSTOMIZATION GROUPS + OPTIONS
// ─────────────────────────────────────────────────────────────────────────────

// GET /menu-items/:itemId/options
exports.getItemOptions = async (req, res) => {
  try {
    const { itemId } = req.params;
    const { rows } = await pool.query(
      `SELECT
         g.id, g.name, g.selection_type, g.is_required,
         g.min_selections, g.max_selections, g.display_order,
         COALESCE(
           json_agg(
             json_build_object(
               'id',             o.id,
               'name',           o.name,
               'price_modifier', o.price_modifier,
               'is_default',     o.is_default,
               'is_available',   o.is_available,
               'display_order',  o.display_order
             ) ORDER BY o.display_order
           ) FILTER (WHERE o.id IS NOT NULL),
           '[]'
         ) AS options
       FROM item_option_groups g
       LEFT JOIN item_options o ON o.group_id = g.id
       WHERE g.menu_item_id = $1
       GROUP BY g.id
       ORDER BY g.display_order`,
      [itemId]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('getItemOptions:', err);
    res.status(500).json({ success: false, message: 'Failed to load options' });
  }
};

// POST /menu-items/:itemId/option-groups
exports.createOptionGroup = async (req, res) => {
  try {
    const { itemId } = req.params;
    const { name, selection_type = 'single', is_required = false,
            min_selections = 0, max_selections = 1, display_order = 0 } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({ success: false, message: 'Group name is required' });
    }

    const { rows: [item] } = await pool.query(
      `SELECT mi.id FROM menu_items mi
       JOIN restaurants r ON r.id = mi.restaurant_id
       WHERE mi.id = $1 AND r.owner_id = $2`,
      [itemId, req.user.id]
    );
    if (!item) return res.status(403).json({ success: false, message: 'Access denied' });

    const { rows: [group] } = await pool.query(
      `INSERT INTO item_option_groups
         (id, menu_item_id, name, selection_type, is_required,
          min_selections, max_selections, display_order)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [itemId, name.trim(), selection_type, is_required,
       min_selections, max_selections, display_order]
    );

    res.status(201).json({ success: true, data: { ...group, options: [] } });
  } catch (err) {
    console.error('createOptionGroup:', err);
    res.status(500).json({ success: false, message: 'Failed to create group' });
  }
};

// PUT /menu-items/option-groups/:groupId
exports.updateOptionGroup = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { name, selection_type, is_required, min_selections, max_selections, display_order } = req.body;

    const { rows: [group] } = await pool.query(
      `SELECT g.id FROM item_option_groups g
       JOIN menu_items mi ON mi.id = g.menu_item_id
       JOIN restaurants r  ON r.id = mi.restaurant_id
       WHERE g.id = $1 AND r.owner_id = $2`,
      [groupId, req.user.id]
    );
    if (!group) return res.status(403).json({ success: false, message: 'Access denied' });

    // 🔥 FIX: Prevent COALESCE Boolean trap where passing `false` gets ignored by PostgreSQL
    const { rows: [updated] } = await pool.query(
      `UPDATE item_option_groups SET
         name           = COALESCE($1, name),
         selection_type  = COALESCE($2, selection_type),
         is_required     = COALESCE($3, is_required),
         min_selections  = COALESCE($4, min_selections),
         max_selections  = COALESCE($5, max_selections),
         display_order   = COALESCE($6, display_order)
       WHERE id = $7
       RETURNING *`,
      [
        name, 
        selection_type, 
        is_required !== undefined ? is_required : null, 
        min_selections, 
        max_selections, 
        display_order, 
        groupId
      ]
    );

    res.json({ success: true, data: updated });
  } catch (err) {
    console.error('updateOptionGroup:', err);
    res.status(500).json({ success: false, message: 'Failed to update group' });
  }
};

// DELETE /menu-items/option-groups/:groupId
exports.deleteOptionGroup = async (req, res) => {
  try {
    const { groupId } = req.params;

    const { rows: [group] } = await pool.query(
      `SELECT g.id FROM item_option_groups g
       JOIN menu_items mi ON mi.id = g.menu_item_id
       JOIN restaurants r  ON r.id = mi.restaurant_id
       WHERE g.id = $1 AND r.owner_id = $2`,
      [groupId, req.user.id]
    );
    if (!group) return res.status(403).json({ success: false, message: 'Access denied' });

    await pool.query(`DELETE FROM item_option_groups WHERE id = $1`, [groupId]);
    res.json({ success: true, message: 'Group deleted' });
  } catch (err) {
    console.error('deleteOptionGroup:', err);
    res.status(500).json({ success: false, message: 'Failed to delete group' });
  }
};

// POST /menu-items/option-groups/:groupId/options
exports.createOption = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { name, price_modifier = 0, is_default = false,
            is_available = true, display_order = 0 } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({ success: false, message: 'Option name is required' });
    }

    const { rows: [group] } = await pool.query(
      `SELECT g.id FROM item_option_groups g
       JOIN menu_items mi ON mi.id = g.menu_item_id
       JOIN restaurants r  ON r.id = mi.restaurant_id
       WHERE g.id = $1 AND r.owner_id = $2`,
      [groupId, req.user.id]
    );
    if (!group) return res.status(403).json({ success: false, message: 'Access denied' });

    if (is_default) {
      await pool.query(
        `UPDATE item_options SET is_default = FALSE WHERE group_id = $1`,
        [groupId]
      );
    }

    const { rows: [option] } = await pool.query(
      `INSERT INTO item_options
         (id, group_id, name, price_modifier, is_default, is_available, display_order)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [groupId, name.trim(), price_modifier, is_default, is_available, display_order]
    );

    res.status(201).json({ success: true, data: option });
  } catch (err) {
    console.error('createOption:', err);
    res.status(500).json({ success: false, message: 'Failed to create option' });
  }
};

// PUT /menu-items/options/:optionId
exports.updateOption = async (req, res) => {
  try {
    const { optionId } = req.params;
    const { name, price_modifier, is_default, is_available, display_order } = req.body;

    const { rows: [opt] } = await pool.query(
      `SELECT o.id, o.group_id FROM item_options o
       JOIN item_option_groups g ON g.id = o.group_id
       JOIN menu_items mi         ON mi.id = g.menu_item_id
       JOIN restaurants r         ON r.id  = mi.restaurant_id
       WHERE o.id = $1 AND r.owner_id = $2`,
      [optionId, req.user.id]
    );
    if (!opt) return res.status(403).json({ success: false, message: 'Access denied' });

    if (is_default) {
      await pool.query(
        `UPDATE item_options SET is_default = FALSE WHERE group_id = $1 AND id != $2`,
        [opt.group_id, optionId]
      );
    }

    // 🔥 FIX: Prevent COALESCE Boolean trap where passing `false` gets ignored by PostgreSQL
    const { rows: [updated] } = await pool.query(
      `UPDATE item_options SET
         name           = COALESCE($1, name),
         price_modifier = COALESCE($2, price_modifier),
         is_default     = COALESCE($3, is_default),
         is_available   = COALESCE($4, is_available),
         display_order  = COALESCE($5, display_order)
       WHERE id = $6
       RETURNING *`,
      [
        name, 
        price_modifier, 
        is_default !== undefined ? is_default : null, 
        is_available !== undefined ? is_available : null, 
        display_order, 
        optionId
      ]
    );

    res.json({ success: true, data: updated });
  } catch (err) {
    console.error('updateOption:', err);
    res.status(500).json({ success: false, message: 'Failed to update option' });
  }
};

// DELETE /menu-items/options/:optionId
exports.deleteOption = async (req, res) => {
  try {
    const { optionId } = req.params;

    const { rows: [opt] } = await pool.query(
      `SELECT o.id FROM item_options o
       JOIN item_option_groups g ON g.id = o.group_id
       JOIN menu_items mi         ON mi.id = g.menu_item_id
       JOIN restaurants r         ON r.id  = mi.restaurant_id
       WHERE o.id = $1 AND r.owner_id = $2`,
      [optionId, req.user.id]
    );
    if (!opt) return res.status(403).json({ success: false, message: 'Access denied' });

    await pool.query(`DELETE FROM item_options WHERE id = $1`, [optionId]);
    res.json({ success: true, message: 'Option deleted' });
  } catch (err) {
    console.error('deleteOption:', err);
    res.status(500).json({ success: false, message: 'Failed to delete option' });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// PRICE COMPARISONS
// ─────────────────────────────────────────────────────────────────────────────

// GET /menu-items/:itemId/price-comparison
exports.getPriceComparison = async (req, res) => {
  try {
    const { itemId } = req.params;

    const { rows: [item] } = await pool.query(
      `SELECT id, name, price FROM menu_items WHERE id = $1`, [itemId]
    );
    if (!item) return res.status(404).json({ success: false, message: 'Item not found' });

    const { rows: competitors } = await pool.query(
      `SELECT agent_name, agent_price, agent_fee, fetched_at
       FROM price_comparisons WHERE menu_item_id = $1 ORDER BY agent_name`,
      [itemId]
    );

    res.json({ success: true, data: { our_price: item.price, item_name: item.name, competitors } });
  } catch (err) {
    console.error('getPriceComparison:', err);
    res.status(500).json({ success: false, message: 'Failed to load price comparison' });
  }
};

// GET /restaurants/:restaurantId/price-comparison
exports.getRestaurantPriceSummary = async (req, res) => {
  try {
    const { restaurantId } = req.params;
    const { rows } = await pool.query(
      `SELECT
         pc.agent_name,
         ROUND(AVG(pc.agent_price - mi.price), 2) AS avg_item_saving,
         ROUND(AVG(pc.agent_fee), 2)               AS avg_their_fee,
         r.delivery_fee                             AS our_fee,
         COUNT(pc.id)::int                          AS items_compared
       FROM price_comparisons pc
       JOIN menu_items mi ON mi.id  = pc.menu_item_id
       JOIN restaurants r ON r.id   = pc.restaurant_id
       WHERE pc.restaurant_id = $1
       GROUP BY pc.agent_name, r.delivery_fee`,
      [restaurantId]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('getRestaurantPriceSummary:', err);
    res.status(500).json({ success: false, message: 'Failed to load price summary' });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// LOYALTY
// ─────────────────────────────────────────────────────────────────────────────

// GET /users/me/loyalty
exports.getLoyalty = async (req, res) => {
  try {
    const { rows: [user] } = await pool.query(
      `SELECT loyalty_points FROM users WHERE id = $1`, [req.user.id]
    );
    const { rows: history } = await pool.query(
      `SELECT type, points, balance, description, created_at
       FROM loyalty_transactions WHERE user_id = $1
       ORDER BY created_at DESC LIMIT 30`,
      [req.user.id]
    );

    const POINT_VALUE = 0.25;
    res.json({
      success: true,
      data: {
        balance:     user ? (user.loyalty_points ?? 0) : 0,
        rupee_value: (user ? ((user.loyalty_points ?? 0) * POINT_VALUE) : 0).toFixed(2),
        point_value: POINT_VALUE,
        history,
      }
    });
  } catch (err) {
    console.error('getLoyalty:', err);
    res.status(500).json({ success: false, message: 'Failed to load loyalty data' });
  }
};

// Internal — call from order controller when order → 'delivered'
exports.awardLoyaltyPoints = async (client, { userId, orderId, orderTotal }) => {
  const EARN_RATE = 10;
  const points = Math.floor(orderTotal / EARN_RATE);
  if (points <= 0) return;

  // 🔥 FIX: Added FOR UPDATE to lock row against race conditions while updating points
  const { rows: [user] } = await client.query(
    `SELECT loyalty_points FROM users WHERE id = $1 FOR UPDATE`, [userId]
  );
  const newBalance = (user?.loyalty_points ?? 0) + points;

  await client.query(
    `UPDATE users SET loyalty_points = $1 WHERE id = $2`, [newBalance, userId]
  );
  await client.query(
    `INSERT INTO loyalty_transactions
       (id, user_id, order_id, type, points, balance, description)
     VALUES (gen_random_uuid(), $1, $2, 'earned', $3, $4, $5)`,
    [userId, orderId, points, newBalance,
     `Earned for order #${String(orderId).slice(-6).toUpperCase()}`]
  );
};

// Internal — call from order controller at checkout when redeeming points
exports.redeemLoyaltyPoints = async (client, { userId, pointsToRedeem, orderId }) => {
  const POINT_VALUE = 0.25;

  const { rows: [user] } = await client.query(
    `SELECT loyalty_points FROM users WHERE id = $1 FOR UPDATE`, [userId]
  );
  if (!user || user.loyalty_points < pointsToRedeem) {
    throw new Error(`Insufficient points. Have: ${user?.loyalty_points ?? 0}`);
  }

  const newBalance = user.loyalty_points - pointsToRedeem;
  const discount   = pointsToRedeem * POINT_VALUE;

  await client.query(
    `UPDATE users SET loyalty_points = $1 WHERE id = $2`, [newBalance, userId]
  );
  await client.query(
    `INSERT INTO loyalty_transactions
       (id, user_id, order_id, type, points, balance, description)
     VALUES (gen_random_uuid(), $1, $2, 'redeemed', $3, $4, $5)`,
    [userId, orderId, -pointsToRedeem, newBalance,
     `Redeemed ${pointsToRedeem} pts for ₹${discount.toFixed(2)} off`]
  );

  return discount;
};