const { pool } = require('../config/db');

// GET /api/menu/:restaurantId/items
const getMenuItems = async (req, res) => {
  try {
    const { restaurantId } = req.params;
    const { category_id, is_veg, is_featured, search } = req.query;

    const conditions = ['mi.restaurant_id = $1'];
    const params = [restaurantId];
    let i = 2;

    if (category_id) { conditions.push(`mi.category_id = $${i++}`); params.push(category_id); }
    if (is_veg !== undefined) { conditions.push(`mi.is_veg = $${i++}`); params.push(is_veg === 'true'); }
    if (is_featured !== undefined) { conditions.push(`mi.is_featured = $${i++}`); params.push(is_featured === 'true'); }
    if (search) {
      conditions.push(`LOWER(mi.name) LIKE $${i++}`);
      params.push(`%${search.toLowerCase()}%`);
    }

    const { rows } = await pool.query(
      `SELECT mi.*, c.name as category_name
       FROM menu_items mi
       LEFT JOIN categories c ON mi.category_id = c.id
       WHERE ${conditions.join(' AND ')}
       ORDER BY mi.is_featured DESC, mi.name`,
      params
    );

    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch menu items' });
  }
};

// POST /api/menu/:restaurantId/items
const createMenuItem = async (req, res) => {
  try {
    const { restaurantId } = req.params;

    // Verify ownership
    const owned = await pool.query(
      'SELECT id FROM restaurants WHERE id = $1 AND owner_id = $2',
      [restaurantId, req.user.id]
    );
    if (!owned.rows.length && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const {
      category_id, name, description, price, image_url, is_veg,
      is_available, is_featured, spice_level, prep_time, calories, tags
    } = req.body;

    const { rows } = await pool.query(
      `INSERT INTO menu_items (
        restaurant_id, category_id, name, description, price, image_url,
        is_veg, is_available, is_featured, spice_level, prep_time, calories, tags
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
      RETURNING *`,
      [restaurantId, category_id, name, description, price, image_url,
       is_veg ?? false, is_available ?? true, is_featured ?? false,
       spice_level ?? 0, prep_time ?? 15, calories, tags]
    );

    res.status(201).json({ success: true, data: rows[0] });
  } catch (err) {
    console.error('Create menu item error:', err);
    res.status(500).json({ success: false, message: 'Failed to create menu item' });
  }
};

// PUT /api/menu/items/:id
const updateMenuItem = async (req, res) => {
  try {
    const { id } = req.params;

    // Verify ownership through restaurant
    const itemResult = await pool.query(
      'SELECT mi.restaurant_id FROM menu_items mi JOIN restaurants r ON mi.restaurant_id = r.id WHERE mi.id = $1 AND (r.owner_id = $2 OR $3 = true)',
      [id, req.user.id, req.user.role === 'admin']
    );

    if (!itemResult.rows.length) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const fields = ['category_id','name','description','price','image_url','is_veg',
                    'is_available','is_featured','spice_level','prep_time','calories','tags'];
    const updates = [];
    const values = [];
    let i = 1;

    fields.forEach(f => {
      if (req.body[f] !== undefined) {
        updates.push(`${f} = $${i++}`);
        values.push(req.body[f]);
      }
    });

    if (!updates.length) {
      return res.status(400).json({ success: false, message: 'No fields to update' });
    }

    values.push(id);
    const { rows } = await pool.query(
      `UPDATE menu_items SET ${updates.join(', ')}, updated_at = NOW() WHERE id = $${i} RETURNING *`,
      values
    );

    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update menu item' });
  }
};

// DELETE /api/menu/items/:id
const deleteMenuItem = async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM menu_items WHERE id = $1', [id]);
    res.json({ success: true, message: 'Menu item deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to delete menu item' });
  }
};

// GET /api/menu/:restaurantId/categories
const getCategories = async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM categories WHERE restaurant_id = $1 ORDER BY display_order',
      [req.params.restaurantId]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch categories' });
  }
};

// POST /api/menu/:restaurantId/categories
const createCategory = async (req, res) => {
  try {
    const { restaurantId } = req.params;
    const { name, display_order } = req.body;

    const { rows } = await pool.query(
      'INSERT INTO categories (restaurant_id, name, display_order) VALUES ($1,$2,$3) RETURNING *',
      [restaurantId, name, display_order || 0]
    );

    res.status(201).json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to create category' });
  }
};

module.exports = {
  getMenuItems, createMenuItem, updateMenuItem, deleteMenuItem,
  getCategories, createCategory,
};
