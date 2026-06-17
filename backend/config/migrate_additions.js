// migrate_additions.js
// Run AFTER your existing migrate.js
// Adds: item customization options, price comparisons, loyalty points
//
// Usage: node backend/config/migrate_additions.js

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const { pool } = require('./db');

const migrate = async () => {
  const client = await pool.connect();
  try {
    console.log('Running additional migrations...');

    // ── 1. ITEM OPTION GROUPS ─────────────────────────────────────────────────
    // e.g. "Choose your milk", "Pick a size", "Add-ons"
    // selection_type: 'single' = radio buttons, 'multiple' = checkboxes
    await client.query(`
      CREATE TABLE IF NOT EXISTS item_option_groups (
        id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        menu_item_id    UUID REFERENCES menu_items(id) ON DELETE CASCADE,
        name            VARCHAR(100) NOT NULL,      -- "Milk Type", "Size", "Add-ons"
        selection_type  VARCHAR(10)  NOT NULL DEFAULT 'single'
                          CHECK (selection_type IN ('single', 'multiple')),
        is_required     BOOLEAN DEFAULT FALSE,      -- must user pick before adding to cart?
        min_selections  INTEGER DEFAULT 0,
        max_selections  INTEGER DEFAULT 1,
        display_order   INTEGER DEFAULT 0,
        created_at      TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // ── 2. ITEM OPTIONS ───────────────────────────────────────────────────────
    // Individual choices within a group
    // price_modifier: 0 for "included", positive for upcharge, negative for discount
    await client.query(`
      CREATE TABLE IF NOT EXISTS item_options (
        id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        group_id        UUID REFERENCES item_option_groups(id) ON DELETE CASCADE,
        name            VARCHAR(100) NOT NULL,      -- "Oat Milk", "Large", "Extra Cheese"
        price_modifier  DECIMAL(10,2) DEFAULT 0,    -- added to base price
        is_default      BOOLEAN DEFAULT FALSE,      -- pre-selected option
        is_available    BOOLEAN DEFAULT TRUE,
        display_order   INTEGER DEFAULT 0,
        created_at      TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Index for fast lookup when rendering a menu item's options
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_option_groups_menu_item
        ON item_option_groups(menu_item_id);
      CREATE INDEX IF NOT EXISTS idx_options_group
        ON item_options(group_id);
    `);

    // ── 3. PRICE COMPARISONS ──────────────────────────────────────────────────
    // Stores competitor prices for a menu item at a given restaurant.
    // agent_name: 'swiggy' | 'zomato' (or any future platform)
    // price: what that platform charges for the SAME item
    // fetched_at: when this data was last refreshed (for stale-data warnings)
    // In production you'd update this via a scheduled scraper/API job.
    // In dev/demo the seed script populates it with realistic offsets.
    await client.query(`
      CREATE TABLE IF NOT EXISTS price_comparisons (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        menu_item_id  UUID REFERENCES menu_items(id) ON DELETE CASCADE,
        restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
        agent_name    VARCHAR(50) NOT NULL,          -- 'swiggy', 'zomato'
        agent_price   DECIMAL(10,2) NOT NULL,        -- their price for this item
        agent_fee     DECIMAL(10,2) DEFAULT 0,       -- their delivery fee
        deep_link     TEXT,                          -- optional URL to their listing
        fetched_at    TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (menu_item_id, agent_name)
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_price_comparisons_item
        ON price_comparisons(menu_item_id);
      CREATE INDEX IF NOT EXISTS idx_price_comparisons_restaurant
        ON price_comparisons(restaurant_id);
    `);

    // ── 4. LOYALTY POINTS ─────────────────────────────────────────────────────
    // Each completed order earns points. Points can be redeemed on checkout.
    // 1 point = ₹0.25 redemption value (configurable in your app constants)
    // type: 'earned' | 'redeemed' | 'expired' | 'bonus'
    await client.query(`
      CREATE TABLE IF NOT EXISTS loyalty_transactions (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id     UUID REFERENCES users(id) ON DELETE CASCADE,
        order_id    UUID REFERENCES orders(id) ON DELETE SET NULL,
        type        VARCHAR(20) NOT NULL CHECK (type IN ('earned','redeemed','expired','bonus')),
        points      INTEGER NOT NULL,               -- positive = credit, negative = debit
        balance     INTEGER NOT NULL,               -- running balance after this tx
        description TEXT,
        created_at  TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Denormalized balance on users table for fast reads (no SUM query needed)
    await client.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS loyalty_points INTEGER DEFAULT 0;
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_loyalty_user
        ON loyalty_transactions(user_id, created_at DESC);
    `);

    // ── 5. REORDER SHORTCUT ───────────────────────────────────────────────────
    // Tracks which orders a user has saved as "favourites" for one-tap reorder.
    // No new table needed — reorder is just replaying order_items from a past order.
    // We add a flag on orders instead.
    await client.query(`
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS is_favourite BOOLEAN DEFAULT FALSE;
    `);

    console.log('✅ Additional migrations completed!');
    console.log('   • item_option_groups — customization groups per menu item');
    console.log('   • item_options        — individual choices within a group');
    console.log('   • price_comparisons   — competitor pricing (Swiggy / Zomato)');
    console.log('   • loyalty_transactions — points ledger');
    console.log('   • users.loyalty_points — denormalized balance');
    console.log('   • orders.is_favourite  — reorder flag');

  } catch (err) {
    console.error('❌ Additional migration failed:', err.message);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
};

migrate();