const { pool } = require('../config/db');

/**
 * Haversine formula — calculates distance between two lat/lng points in km.
 * Used as a SQL expression so filtering happens in the database.
 */
const haversineSQL = (latParamIdx, lngParamIdx, tableAlias = 'r') => `
  (6371 * acos(
    LEAST(1, GREATEST(-1,
      cos(radians($${latParamIdx})) * cos(radians(${tableAlias}.latitude))
      * cos(radians(${tableAlias}.longitude) - radians($${lngParamIdx}))
      + sin(radians($${latParamIdx})) * sin(radians(${tableAlias}.latitude))
    ))
  ))
`;

// GET /api/restaurants
const getRestaurants = async (req, res) => {
  try {
    const {
      search, cuisine, min_rating,
      lat, lng,              // user's coordinates
      city,                  // fallback: filter by city name
      radius = 15,           // km — default search radius
      sort = 'distance',     // distance | avg_rating | delivery_fee | name
      page = 1, limit = 20,
    } = req.query;

    const params     = [];
    const conditions = ['r.is_active = TRUE'];
    let   p          = 1;

    const hasCoords = lat && lng && !isNaN(parseFloat(lat)) && !isNaN(parseFloat(lng));

    // 1. PIN COORDINATES TO THE FRONT (Ensures $1 and $2 are always lat and lng)
    if (hasCoords) {
      params.push(parseFloat(lat), parseFloat(lng), parseFloat(radius)); // $1, $2, $3
      p = 4; 

      if (city) {
        // CORRECTED FALLBACK OVERRIDE:
        // Match if the restaurant falls inside the search radius OR matches the user's city name text string.
        conditions.push(`(
          LOWER(r.city) = LOWER($${p})
          OR (${haversineSQL(1, 2)} <= $3)
        )`);
        params.push(city.trim());
        p++;
      } else {
        conditions.push(`(${haversineSQL(1, 2)} <= $3)`);
      }
    } else if (city) {
      // Safe fallback if coords are completely missing
      conditions.push(`LOWER(r.city) = LOWER($${p++})`);
      params.push(city.trim());
    }

    // 2. DYNAMIC FILTERS (Append cleanly using pointer tracking)
    if (search) {
      conditions.push(`(
        LOWER(r.name) LIKE $${p}
        OR LOWER(r.cuisine_type) LIKE $${p}
        OR LOWER(r.city) LIKE $${p}
        OR LOWER(r.description) LIKE $${p}
      )`);
      params.push(`%${search.toLowerCase()}%`);
      p++;
    }

    if (cuisine) {
      conditions.push(`LOWER(r.cuisine_type) LIKE $${p++}`);
      params.push(`%${cuisine.toLowerCase()}%`);
    }

    if (min_rating) {
      conditions.push(`r.avg_rating >= $${p++}`);
      params.push(parseFloat(min_rating));
    }

    const WHERE = conditions.join(' AND ');

    // Distance expression safely points to the stable $1 and $2 parameters
    const distanceExpr = hasCoords
      ? `${haversineSQL(1, 2)} AS distance_km,`
      : `NULL AS distance_km,`;

    // Sort mapping logic
    const sortMap = {
      distance:     hasCoords ? `distance_km ASC NULLS LAST` : 'r.avg_rating DESC',
      avg_rating:   'r.avg_rating DESC',
      delivery_fee: 'r.delivery_fee ASC',
      name:         'r.name ASC',
    };
    const orderBy = sortMap[sort] || sortMap.distance;

    // Total Count Query
    const countResult = await pool.query(
      `SELECT COUNT(*) FROM restaurants r WHERE ${WHERE}`,
      params
    );

    // Context parameters for pagination limits
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const dataParams = [...params, parseInt(limit), offset];
    
    const limitParamIdx = p++;
    const offsetParamIdx = p++;

    const dataQuery = `
      SELECT
         r.id, r.name, r.description, r.cuisine_type,
         r.logo_url, r.cover_url,
         r.city, r.state,
         r.latitude, r.longitude,
         r.avg_rating, r.total_ratings,
         r.delivery_fee, r.avg_delivery_time,
         r.min_order_amount, r.delivery_radius_km,
         r.is_open, r.opening_time, r.closing_time,
         ${distanceExpr}
         CASE WHEN r.is_open THEN 0 ELSE 1 END AS sort_open
       FROM restaurants r
       WHERE ${WHERE}
       ORDER BY sort_open ASC, ${orderBy}
       LIMIT $${limitParamIdx} OFFSET $${offsetParamIdx}
    `;

    const dataResult = await pool.query(dataQuery, dataParams);

    res.json({
      success: true,
      data: {
        restaurants: dataResult.rows,
        pagination: {
          total: parseInt(countResult.rows[0].count),
          page:  parseInt(page),
          limit: parseInt(limit),
          pages: Math.ceil(parseInt(countResult.rows[0].count) / parseInt(limit)),
        },
        location_used: hasCoords ? { lat: parseFloat(lat), lng: parseFloat(lng), radius_km: parseFloat(radius) }
                                 : city ? { city } : null,
      },
    });
  } catch (err) {
    console.error('Get restaurants error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch restaurants' });
  }
};

// GET /api/restaurants/:id
const getRestaurant = async (req, res) => {
  try {
    const { id } = req.params;

    const [rResult, menuResult, catResult] = await Promise.all([
      pool.query(
        `SELECT r.*, u.full_name as owner_name
         FROM restaurants r JOIN users u ON r.owner_id = u.id
         WHERE r.id = $1 AND r.is_active = TRUE`,
        [id]
      ),
      pool.query(
        `SELECT mi.*, c.name as category_name
         FROM menu_items mi
         LEFT JOIN categories c ON mi.category_id = c.id
         WHERE mi.restaurant_id = $1 AND mi.is_available = TRUE
         ORDER BY c.display_order ASC NULLS LAST, mi.is_featured DESC, mi.name ASC`,
        [id]
      ),
      pool.query(
        'SELECT * FROM categories WHERE restaurant_id = $1 ORDER BY display_order ASC',
        [id]
      ),
    ]);

    if (!rResult.rows.length) {
      return res.status(404).json({ success: false, message: 'Restaurant not found' });
    }

    // Maps menu items dynamically to categories
    const menuByCategory = catResult.rows.map(cat => ({
      ...cat,
      items: menuResult.rows.filter(item => item.category_id === cat.id)
    }));

    const uncategorized = menuResult.rows.filter(item => !item.category_id);
    if (uncategorized.length) {
      menuByCategory.push({ id: null, name: 'Other', items: uncategorized });
    }

    res.json({ success: true, data: { restaurant: rResult.rows[0], menu: menuByCategory } });
  } catch (err) {
    console.error('Get restaurant error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch restaurant' });
  }
};

// POST /api/restaurants
const createRestaurant = async (req, res) => {
  try {
    const {
      name, description, cuisine_type, address_line1, city, state, postal_code,
      phone, email, opening_time, closing_time, min_order_amount, delivery_fee,
      avg_delivery_time, delivery_radius_km, latitude, longitude,
    } = req.body;

    const { rows } = await pool.query(
      `INSERT INTO restaurants (
         owner_id, name, description, cuisine_type,
         address_line1, city, state, postal_code,
         phone, email, opening_time, closing_time,
         min_order_amount, delivery_fee, avg_delivery_time, delivery_radius_km,
         latitude, longitude
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
       RETURNING *`,
      [
        req.user.id, name, description, cuisine_type,
        address_line1, city, state, postal_code,
        phone || null, email || null,
        opening_time || '09:00', closing_time || '22:00',
        min_order_amount || 0, delivery_fee || 0,
        avg_delivery_time || 30, delivery_radius_km || 10,
        latitude || null, longitude || null,
      ]
    );

    res.status(201).json({ success: true, data: rows[0] });
  } catch (err) {
    console.error('Create restaurant error:', err);
    res.status(500).json({ success: false, message: 'Failed to create restaurant' });
  }
};

// PUT /api/restaurants/:id
const updateRestaurant = async (req, res) => {
  try {
    const { id } = req.params;

    if (req.user.role !== 'admin') {
      const owned = await pool.query(
        'SELECT id FROM restaurants WHERE id = $1 AND owner_id = $2',
        [id, req.user.id]
      );
      if (!owned.rows.length) return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const allowed = [
      'name','description','cuisine_type','address_line1','city','state','postal_code',
      'phone','email','opening_time','closing_time','min_order_amount','delivery_fee',
      'avg_delivery_time','delivery_radius_km','is_open','latitude','longitude',
      'logo_url','cover_url',
    ];

    const updates = [];
    const values  = [];
    let i = 1;

    allowed.forEach(f => {
      if (req.body[f] !== undefined) {
        updates.push(`${f} = $${i++}`);
        values.push(req.body[f]);
      }
    });

    if (!updates.length) return res.status(400).json({ success: false, message: 'No fields to update' });

    values.push(id);
    const { rows } = await pool.query(
      `UPDATE restaurants SET ${updates.join(', ')} WHERE id = $${i} RETURNING *`,
      values
    );

    res.json({ success: true, data: rows[0] });
  } catch (err) {
    console.error('Update restaurant error:', err);
    res.status(500).json({ success: false, message: 'Failed to update restaurant' });
  }
};

// GET /api/restaurants/owner/me
const getMyRestaurants = async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM restaurants WHERE owner_id = $1 ORDER BY created_at DESC',
      [req.user.id]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch restaurants' });
  }
};

// GET /api/restaurants/:id/orders
const getRestaurantOrders = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, page = 1, limit = 20 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    if (req.user.role !== 'admin') {
      const owned = await pool.query(
        'SELECT id FROM restaurants WHERE id = $1 AND owner_id = $2',
        [id, req.user.id]
      );
      if (!owned.rows.length) return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const conditions = ['o.restaurant_id = $1'];
    const params     = [id];
    let p = 2;

    if (status) { conditions.push(`o.status = $${p++}`); params.push(status); }

    params.push(parseInt(limit), offset);
    const { rows } = await pool.query(
      `SELECT o.id, o.order_number, o.status, o.payment_status, o.total,
              o.delivery_address, o.special_instructions, o.created_at,
              u.full_name as customer_name, u.phone as customer_phone,
              json_agg(json_build_object(
                'name', oi.name, 
                'quantity', oi.quantity, 
                'price', oi.price,
                'customizations', CASE 
                                    WHEN oi.customizations IS NULL THEN NULL 
                                    ELSE oi.customizations::jsonb 
                                  END
              ) ORDER BY oi.created_at) as items
       FROM orders o
       JOIN users u ON o.customer_id = u.id
       JOIN order_items oi ON oi.order_id = o.id
       WHERE ${conditions.join(' AND ')}
       GROUP BY o.id, u.full_name, u.phone
       ORDER BY o.created_at DESC
       LIMIT $${p} OFFSET $${p + 1}`,
      params
    );

    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('Get restaurant orders error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch orders' });
  }
};

// POST /api/restaurants/update-location
const updateUserLocation = async (req, res) => {
  try {
    const { lat, lng, city } = req.body;

    if (!req.user) {
      console.error('❌ Location Update Error: req.user is undefined. Check your authentication middleware.');
      return res.status(401).json({ success: false, message: 'User context not found' });
    }

    const userId = req.user.id || req.user.userId || req.user._id;

    if (!userId) {
      console.error('❌ Location Update Error: Could not find an ID on req.user:', req.user);
      return res.status(400).json({ success: false, message: 'Invalid user identifier profile context' });
    }

    console.log(`📍 Updating location for user ${userId}: Lat=${lat}, Lng=${lng}, City=${city}`);

    await pool.query(
      `UPDATE users 
       SET last_known_lat = $1, last_known_lng = $2, last_known_city = $3 
       WHERE id = $4`,
      [
        lat !== undefined && lat !== '' ? parseFloat(lat) : null, 
        lng !== undefined && lng !== '' ? parseFloat(lng) : null, 
        city || null, 
        userId
      ]
    );

    return res.json({ success: true });
  } catch (err) {
    console.error('❌ Detailed updateUserLocation Error:', err.message);
    return res.status(500).json({ 
      success: false, 
      message: 'Failed to update location',
      error: err.message 
    });
  }
};

module.exports = {
  getRestaurants, getRestaurant, createRestaurant,
  updateRestaurant, getMyRestaurants, getRestaurantOrders,
  updateUserLocation,
};