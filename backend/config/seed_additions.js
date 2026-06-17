// seed_additions.js
// Run AFTER migrate_additions.js and the existing seed.js
// Populates: item customization options + simulated competitor prices
//
// Usage: node backend/config/seed_additions.js

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const crypto = require('crypto');
const { pool } = require('./db');

// ── CUSTOMIZATION TEMPLATES by cuisine / item name keyword ───────────────────
// Each entry matches menu items by keyword in their name (case-insensitive).
// The first match wins, so order from most specific to least specific.
const CUSTOMIZATION_RULES = [
  // ── Coffee / Drinks ──────────────────────────────────────────────────────
  {
    match: ['coffee', 'latte', 'brew', 'cappuccino', 'espresso'],
    groups: [
      {
        name: 'Milk Type', selection_type: 'single', is_required: true,
        options: [
          { name: 'Full Fat Milk',  price_modifier: 0,   is_default: true },
          { name: 'Skimmed Milk',   price_modifier: 0 },
          { name: 'Oat Milk',       price_modifier: 20 },
          { name: 'Almond Milk',    price_modifier: 30 },
          { name: 'Soy Milk',       price_modifier: 20 },
        ]
      },
      {
        name: 'Size', selection_type: 'single', is_required: true,
        options: [
          { name: 'Regular (8 oz)',  price_modifier: 0,   is_default: true },
          { name: 'Medium (12 oz)', price_modifier: 30 },
          { name: 'Large (16 oz)',  price_modifier: 55 },
        ]
      },
      {
        name: 'Extras', selection_type: 'multiple', is_required: false,
        max_selections: 3,
        options: [
          { name: 'Extra Shot',      price_modifier: 40 },
          { name: 'Vanilla Syrup',   price_modifier: 25 },
          { name: 'Caramel Drizzle', price_modifier: 25 },
          { name: 'Whipped Cream',   price_modifier: 20 },
        ]
      },
    ]
  },

  // ── Shakes / Milkshakes ───────────────────────────────────────────────────
  {
    match: ['shake', 'sundae', 'smoothie'],
    groups: [
      {
        name: 'Size', selection_type: 'single', is_required: true,
        options: [
          { name: 'Regular (300ml)', price_modifier: 0,  is_default: true },
          { name: 'Large (500ml)',   price_modifier: 40 },
          { name: 'XL (700ml)',      price_modifier: 70 },
        ]
      },
      {
        name: 'Toppings', selection_type: 'multiple', is_required: false,
        max_selections: 3,
        options: [
          { name: 'Oreo Crumble',    price_modifier: 30 },
          { name: 'Choco Chips',     price_modifier: 20 },
          { name: 'Sprinkles',       price_modifier: 10 },
          { name: 'Extra Scoop',     price_modifier: 50 },
        ]
      },
    ]
  },

  // ── Pizza ─────────────────────────────────────────────────────────────────
  {
    match: ['pizza'],
    groups: [
      {
        name: 'Size', selection_type: 'single', is_required: true,
        options: [
          { name: 'Personal (6")',  price_modifier: -60, is_default: false },
          { name: 'Regular (8")',   price_modifier: 0,   is_default: true },
          { name: 'Medium (10")',   price_modifier: 80 },
          { name: 'Large (12")',    price_modifier: 150 },
        ]
      },
      {
        name: 'Crust', selection_type: 'single', is_required: true,
        options: [
          { name: 'Thin Crust',      price_modifier: 0,   is_default: true },
          { name: 'Thick Crust',     price_modifier: 0 },
          { name: 'Cheese Burst',    price_modifier: 60 },
          { name: 'Whole Wheat',     price_modifier: 20 },
        ]
      },
      {
        name: 'Extra Toppings', selection_type: 'multiple', is_required: false,
        max_selections: 4,
        options: [
          { name: 'Extra Cheese',    price_modifier: 40 },
          { name: 'Jalapeños',       price_modifier: 20 },
          { name: 'Black Olives',    price_modifier: 20 },
          { name: 'Baby Corn',       price_modifier: 20 },
          { name: 'Mushrooms',       price_modifier: 30 },
        ]
      },
    ]
  },

  // ── Burger ────────────────────────────────────────────────────────────────
  {
    match: ['burger'],
    groups: [
      {
        name: 'Bun Type', selection_type: 'single', is_required: false,
        options: [
          { name: 'Regular Bun',    price_modifier: 0,  is_default: true },
          { name: 'Sesame Bun',     price_modifier: 0 },
          { name: 'Brioche Bun',    price_modifier: 20 },
          { name: 'Lettuce Wrap',   price_modifier: 0 },
        ]
      },
      {
        name: 'Add-ons', selection_type: 'multiple', is_required: false,
        max_selections: 4,
        options: [
          { name: 'Extra Patty',    price_modifier: 60 },
          { name: 'Cheese Slice',   price_modifier: 30 },
          { name: 'Fried Egg',      price_modifier: 25 },
          { name: 'Bacon Strip',    price_modifier: 45 },
          { name: 'Avocado',        price_modifier: 40 },
        ]
      },
      {
        name: 'Spice Level', selection_type: 'single', is_required: false,
        options: [
          { name: 'Mild',           price_modifier: 0,  is_default: true },
          { name: 'Medium',         price_modifier: 0 },
          { name: 'Hot',            price_modifier: 0 },
          { name: 'Extra Hot 🌶️',   price_modifier: 0 },
        ]
      },
    ]
  },

  // ── Biryani ───────────────────────────────────────────────────────────────
  {
    match: ['biryani'],
    groups: [
      {
        name: 'Portion Size', selection_type: 'single', is_required: true,
        options: [
          { name: 'Half (1 person)',  price_modifier: -60, is_default: false },
          { name: 'Full (1 person)',  price_modifier: 0,   is_default: true },
          { name: 'Family (2–3)',     price_modifier: 120 },
        ]
      },
      {
        name: 'Accompaniments', selection_type: 'multiple', is_required: false,
        max_selections: 2,
        options: [
          { name: 'Extra Raita',     price_modifier: 30 },
          { name: 'Mirchi Ka Salan', price_modifier: 40 },
          { name: 'Boiled Egg (2)',  price_modifier: 25 },
        ]
      },
      {
        name: 'Spice Level', selection_type: 'single', is_required: false,
        options: [
          { name: 'Mild',   price_modifier: 0, is_default: true },
          { name: 'Medium', price_modifier: 0 },
          { name: 'Spicy',  price_modifier: 0 },
        ]
      },
    ]
  },

  // ── Dosa / South Indian ───────────────────────────────────────────────────
  {
    match: ['dosa'],
    groups: [
      {
        name: 'Filling', selection_type: 'single', is_required: false,
        options: [
          { name: 'Regular Masala',  price_modifier: 0,  is_default: true },
          { name: 'Onion Masala',    price_modifier: 10 },
          { name: 'Paneer Masala',   price_modifier: 30 },
          { name: 'Cheese Masala',   price_modifier: 25 },
        ]
      },
      {
        name: 'Extras', selection_type: 'multiple', is_required: false,
        max_selections: 2,
        options: [
          { name: 'Extra Chutney',   price_modifier: 10 },
          { name: 'Extra Sambar',    price_modifier: 10 },
          { name: 'Ghee Drizzle',    price_modifier: 15 },
        ]
      },
    ]
  },

  // ── Naan / Roti / Bread ───────────────────────────────────────────────────
  {
    match: ['naan', 'roti', 'paratha', 'bread', 'baguette'],
    groups: [
      {
        name: 'Quantity', selection_type: 'single', is_required: true,
        options: [
          { name: '1 piece',  price_modifier: 0,  is_default: true },
          { name: '2 pieces', price_modifier: -10 },  // slight bulk discount
          { name: '4 pieces', price_modifier: -30 },
        ]
      },
      {
        name: 'Butter', selection_type: 'single', is_required: false,
        options: [
          { name: 'Plain',       price_modifier: 0, is_default: true },
          { name: 'With Butter', price_modifier: 10 },
          { name: 'With Ghee',   price_modifier: 15 },
        ]
      },
    ]
  },

  // ── Kebab / Tikka / Grilled ───────────────────────────────────────────────
  {
    match: ['kebab', 'tikka', 'sizzler', 'grilled'],
    groups: [
      {
        name: 'Portion', selection_type: 'single', is_required: true,
        options: [
          { name: 'Half (4 pcs)',  price_modifier: -50, is_default: false },
          { name: 'Full (8 pcs)',  price_modifier: 0,   is_default: true },
        ]
      },
      {
        name: 'Accompaniment', selection_type: 'single', is_required: false,
        options: [
          { name: 'Mint Chutney',   price_modifier: 0,  is_default: true },
          { name: 'Garlic Sauce',   price_modifier: 0 },
          { name: 'Roomali Roti',   price_modifier: 20 },
        ]
      },
    ]
  },
];

// ── PRICE COMPARISON SIMULATOR ────────────────────────────────────────────────
// In production, replace this with real scraper data.
// Swiggy typically charges 10–25% more; Zomato 5–20% more.
// Delivery fees also differ. We add realistic variance per item.
function simulateCompetitorPrice(basePrice) {
  const swiggyMarkup  = 1.10 + (Math.random() * 0.15); // 10–25% higher
  const zomatoMarkup  = 1.05 + (Math.random() * 0.15); // 5–20% higher
  const swiggyFee     = [29, 39, 49, 59][Math.floor(Math.random() * 4)];
  const zomatoFee     = [25, 35, 49][Math.floor(Math.random() * 3)];

  return {
    swiggy: {
      price: Math.round((basePrice * swiggyMarkup) / 5) * 5,  // round to ₹5
      fee:   swiggyFee,
    },
    zomato: {
      price: Math.round((basePrice * zomatoMarkup) / 5) * 5,
      fee:   zomatoFee,
    },
  };
}

// ── MATCH HELPER ──────────────────────────────────────────────────────────────
function findCustomizationRule(itemName) {
  const lower = itemName.toLowerCase();
  for (const rule of CUSTOMIZATION_RULES) {
    if (rule.match.some(keyword => lower.includes(keyword))) {
      return rule;
    }
  }
  return null;
}

const seed = async () => {
  const client = await pool.connect();
  try {
    console.log('🌱 Seeding additional data...');

    // Wipe previous runs of this seeder cleanly
    await client.query(`DELETE FROM item_options;`);
    await client.query(`DELETE FROM item_option_groups;`);
    await client.query(`DELETE FROM price_comparisons;`);
    await client.query(`UPDATE users SET loyalty_points = 0;`);

    console.log('  🗑️  Cleared previous customization + comparison data.');

    // Fetch all menu items
    const { rows: menuItems } = await client.query(
      `SELECT id, name, price FROM menu_items`
    );

    console.log(`  📦 Processing ${menuItems.length} menu items...`);

    let customizedCount = 0;
    let comparisonCount = 0;

    for (const item of menuItems) {
      // ── Customizations ────────────────────────────────────────────────────
      const rule = findCustomizationRule(item.name);
      if (rule) {
        for (let gi = 0; gi < rule.groups.length; gi++) {
          const g = rule.groups[gi];
          const groupRes = await client.query(
            `INSERT INTO item_option_groups
               (id, menu_item_id, name, selection_type, is_required,
                min_selections, max_selections, display_order)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING id`,
            [
              crypto.randomUUID(),
              item.id,
              g.name,
              g.selection_type,
              g.is_required ?? false,
              g.min_selections ?? 0,
              g.max_selections ?? (g.selection_type === 'single' ? 1 : 10),
              gi,
            ]
          );
          const groupId = groupRes.rows[0].id;

          for (let oi = 0; oi < g.options.length; oi++) {
            const o = g.options[oi];
            await client.query(
              `INSERT INTO item_options
                 (id, group_id, name, price_modifier, is_default, is_available, display_order)
               VALUES ($1, $2, $3, $4, $5, TRUE, $6)`,
              [
                crypto.randomUUID(),
                groupId,
                o.name,
                o.price_modifier ?? 0,
                o.is_default ?? false,
                oi,
              ]
            );
          }
        }
        customizedCount++;
      }

      // ── Price comparisons ─────────────────────────────────────────────────
      const { swiggy, zomato } = simulateCompetitorPrice(Number(item.price));

      // Get restaurant_id for this item
      const { rows: [{ restaurant_id }] } = await client.query(
        `SELECT restaurant_id FROM menu_items WHERE id = $1`, [item.id]
      );

      await client.query(
        `INSERT INTO price_comparisons
           (id, menu_item_id, restaurant_id, agent_name, agent_price, agent_fee, fetched_at)
         VALUES ($1, $2, $3, 'swiggy', $4, $5, NOW())
         ON CONFLICT (menu_item_id, agent_name) DO UPDATE
           SET agent_price = EXCLUDED.agent_price,
               agent_fee   = EXCLUDED.agent_fee,
               fetched_at  = NOW()`,
        [crypto.randomUUID(), item.id, restaurant_id, swiggy.price, swiggy.fee]
      );

      await client.query(
        `INSERT INTO price_comparisons
           (id, menu_item_id, restaurant_id, agent_name, agent_price, agent_fee, fetched_at)
         VALUES ($1, $2, $3, 'zomato', $4, $5, NOW())
         ON CONFLICT (menu_item_id, agent_name) DO UPDATE
           SET agent_price = EXCLUDED.agent_price,
               agent_fee   = EXCLUDED.agent_fee,
               fetched_at  = NOW()`,
        [crypto.randomUUID(), item.id, restaurant_id, zomato.price, zomato.fee]
      );

      comparisonCount += 2;
    }

    console.log(`  ✓ Customizations added for ${customizedCount} menu items`);
    console.log(`  ✓ ${comparisonCount} price comparison rows inserted`);
    console.log('🏁 Additional seed complete!');

  } catch (err) {
    console.error('❌ Seed failed:', err.message);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
};

seed();