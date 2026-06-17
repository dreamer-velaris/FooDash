require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const bcrypt = require('bcryptjs');
const crypto = require('crypto'); // Native Node utility for flawless, compliant UUID generation
const { pool } = require('./db');

// ── PRICE TIER STRATEGY CONFIGURATION ──────────────────────────────────────────
const PRICE_TIERS = {
  BUDGET:  { multiplier: 0.8, modifier: (name) => name },
  MID:     { multiplier: 1.2, modifier: (name) => name },
  PREMIUM: { multiplier: 1.8, modifier: (name) => `Chef's Special ${name}` },
  LUXURY:  { multiplier: 2.5, modifier: (name) => `Signature Grand ${name}` }
};

// ── EXPLICIT DISH TEMPLATES BY CUISINE TYPE ─────────────────────────────────────
const menuTemplates = {
  'North Indian': [
    { name: 'Butter Chicken', basePrice: 220, isVeg: false },
    { name: 'Paneer Butter Masala', basePrice: 180, isVeg: true },
    { name: 'Dal Makhani', basePrice: 160, isVeg: true },
    { name: 'Garlic Naan', basePrice: 40, isVeg: true },
    { name: 'Tandoori Roti', basePrice: 20, isVeg: true }
  ],
  'Chinese': [
    { name: 'Veg Chow Mein', basePrice: 190, isVeg: true },
    { name: 'Chicken Manchurian', basePrice: 200, isVeg: false },
    { name: 'Spring Rolls (4 Pcs)', basePrice: 150, isVeg: true },
    { name: 'Sweet & Sour Chicken', basePrice: 220, isVeg: false },
    { name: 'Honey Chicken', basePrice: 240, isVeg: false }
  ],
  'Korean': [
    { name: 'Bulgogi', basePrice: 300, isVeg: false },
    { name: 'Bibimbap', basePrice: 300, isVeg: true },
    { name: 'Kimchi Fried Rice', basePrice: 500, isVeg: true },
    { name: 'Galbi', basePrice: 400, isVeg: false }
  ],
  'Pizza': [
    { name: 'Margherita Pizza', basePrice: 199, isVeg: true },
    { name: 'Farmhouse Veggie Supreme Pizza', basePrice: 299, isVeg: true },
    { name: 'Fiery Chicken Pepperoni Pizza', basePrice: 349, isVeg: false },
    { name: 'Cheesy Garlic Breadsticks', basePrice: 99, isVeg: true },
    { name: 'Classic Veggie Delight Pizza', basePrice: 249, isVeg: true },
    { name: 'Choco-Lava Cake', basePrice: 199, isVeg: true }
  ],
  'Biryani': [
    { name: 'Hyderabadi Chicken Dum Biryani', basePrice: 240, isVeg: false },
    { name: 'Special Mutton Dum Biryani', basePrice: 320, isVeg: false },
    { name: 'Veg Aromas Handi Biryani', basePrice: 180, isVeg: true },
    { name: 'Mirchi Ka Salan & Raita Combo', basePrice: 40, isVeg: true }
  ],
  'Desserts & Shakes': [
    { name: 'Classic Chocolate Thick Shake', basePrice: 120, isVeg: true },
    { name: 'Almond Brownie Fudge Sundae', basePrice: 150, isVeg: true },
    { name: 'Red Velvet Pastry Slice', basePrice: 90, isVeg: true },
    { name: 'Strawberry Cheesecake Jar', basePrice: 130, isVeg: true },
    { name: 'Mango Lassi with a Twist', basePrice: 110, isVeg: true },
    { name: 'Gulab Jamun Cheesecake', basePrice: 140, isVeg: true }
  ],
  'Gujarati': [
    { name: 'Special Surti Locho Plate', basePrice: 60, isVeg: true },
    { name: 'Nylon Khaman Dhokla', basePrice: 50, isVeg: true },
    { name: 'Fafda Jalebi Premium Combo', basePrice: 110, isVeg: true },
    { name: 'Gujarati Thali with Dal, Roti, Rice & Sabzi', basePrice: 150, isVeg: true }
  ],
  'Continental': [
    { name: 'Grilled Chicken Sizzler Plate', basePrice: 320, isVeg: false },
    { name: 'Wild Mushroom Alfredo Pasta', basePrice: 240, isVeg: true },
    { name: 'Garlic Rubbed Crusty Baguette', basePrice: 80, isVeg: true },
    { name: 'Classic Caesar Salad with Grilled Chicken', basePrice: 200, isVeg: false },
    { name: 'Creamy Spinach & Artichoke Dip with Tortilla Chips', basePrice: 150, isVeg: true },
    { name: 'Grilled Veggie & Hummus Wrap', basePrice: 180, isVeg: true }
  ],
  'Fast Food': [
    { name: 'Crispy Veg Double-Decker Burger', basePrice: 89, isVeg: true },
    { name: 'Classic Crunch Chicken Burger', basePrice: 119, isVeg: false },
    { name: 'Peri Peri Seasoned Crinkle Fries', basePrice: 69, isVeg: true },
    { name: 'Steamed Spicy Vegetable Momos', basePrice: 79, isVeg: true },
    { name: 'Paneer Tikka Wrap with Mint Chutney', basePrice: 99, isVeg: true },
    { name: 'Loaded Chicken Nachos with Cheese', basePrice: 149, isVeg: false }
  ],
  'Cafe & Bakery': [
    { name: 'Artisanal Cold Brew Coffee', basePrice: 140, isVeg: true },
    { name: 'Classic Roasted Café Latte', basePrice: 120, isVeg: true },
    { name: 'Butter Croissant & Jam Pack', basePrice: 90, isVeg: true },
    { name: 'Decadent Chocolate Fudge Brownie', basePrice: 110, isVeg: true },
    { name: 'Signature Red Velvet Cupcake', basePrice: 80, isVeg: true },
    { name: 'Flaky Almond Croissant', basePrice: 100, isVeg: true }
  ],
  'Mughlai': [
    { name: 'Mutton Seekh Kebab Shish', basePrice: 260, isVeg: false },
    { name: 'Rich Chicken Rezala Curry', basePrice: 240, isVeg: false },
    { name: 'Khamiri Roti Basket', basePrice: 30, isVeg: true }
  ],
  'Seafood': [
    { name: 'Butter Garlic Tiger Crabs', basePrice: 450, isVeg: false },
    { name: 'Traditional Fish Molee Curry', basePrice: 320, isVeg: false },
    { name: 'Spicy Pan-Seared Coastal Prawns', basePrice: 350, isVeg: false },
    { name: 'Crispy Calamari Rings with Aioli', basePrice: 220, isVeg: false }
  ],
  'South Indian': [
    { name: 'Ghee Podi Masala Dosa', basePrice: 90, isVeg: true },
    { name: 'Steaming Melt-in-Mouth Idlis (2 Pcs)', basePrice: 45, isVeg: true },
    { name: 'Traditional Meter Filter Coffee', basePrice: 40, isVeg: true },
    { name: 'Chicken Chettinad Pepper Fry', basePrice: 220, isVeg: false },
    { name: 'Spicy Andhra Gongura Mutton', basePrice: 300, isVeg: false },
    { name: 'Chicken Dosa Combo with Sambar & Chutney', basePrice: 150, isVeg: false }
  ],
  'Awadhi Mughlai': [
    { name: 'Melt-in-Mouth Galouti Kebab', basePrice: 280, isVeg: false },
    { name: 'Slow-Cooked Dum Awadhi Murgh', basePrice: 260, isVeg: false },
    { name: 'Fragrant Mughlai Shahi Tukda', basePrice: 90, isVeg: true },
    { name: 'Soft Roomali Roti', basePrice: 25, isVeg: true  },
    { name: 'Saffron-Infused Zafrani Pulao', basePrice: 150, isVeg: true  },
    { name: 'Rich Mutton Nihari', basePrice: 300, isVeg: false },
    { name: 'Royal Awadhi Paneer Pasanda', basePrice: 220, isVeg: true },
    { name: 'Traditional Sheermal Bread', basePrice: 30, isVeg: true },
    { name: 'Deluxe Awadhi Mutton Biryani', basePrice: 350, isVeg: false },
    { name: 'Classic Awadhi Chicken Korma', basePrice: 240, isVeg: false },
    { name: 'Authentic Awadhi Veg Pulao', basePrice: 180, isVeg: true },
    { name: 'Sizzling Awadhi Tandoori Platter', basePrice: 400, isVeg: false },
    { name: 'Fragrant Awadhi Mutton Rogan Josh', basePrice: 320, isVeg: false }
  ],
  'Awadhi': [
    { name: 'Slow-Cooked Awadhi Lamb Gravy', basePrice: 310, isVeg: false },
    { name: 'Royal Vegetarian Thali Feast', basePrice: 220, isVeg: true },
    { name: 'Saffron-Infused Awadhi Pulao', basePrice: 180, isVeg: true },
    { name: 'Melt-in-Mouth Awadhi Galouti Kebab', basePrice: 280, isVeg: false },
    { name: 'Fragrant Awadhi Mutton Nihari', basePrice: 300, isVeg: false }
  ],
  'Bengali': [
    { name: 'Traditional Kosha Mangsho Mutton', basePrice: 290, isVeg: false },
    { name: 'Chingri Malai Prawn Curry', basePrice: 310, isVeg: false },
    { name: 'Authentic Mishti Doi Pot', basePrice: 50, isVeg: true },
    { name: 'Classic Shorshe Ilish Hilsa Fish', basePrice: 350, isVeg: false },
    { name: 'Fluffy Luchi & Aloo Dum Combo', basePrice: 120, isVeg: true },
    { name: 'Signature Bengali Fish Fry', basePrice: 270, isVeg: false },
    { name: 'Traditional Bengali Prawn Malai Curry', basePrice: 320, isVeg: false },
    { name: 'Rosgolla & Sandesh Sweet Platter', basePrice: 80, isVeg: true }
  ],
  'Rajasthani': [
    { name: 'Authentic Dal Baati Churma Thali', basePrice: 250, isVeg: true },
    { name: 'Fiery Heritage Rajasthani Laal Maas', basePrice: 340, isVeg: false },
    { name: 'Royal Gatte Ki Sabzi', basePrice: 180, isVeg: true },
    { name: 'Traditional Rajasthani Ker Sangri', basePrice: 150, isVeg: true },
    { name: 'Mirchi Vada & Jalebi Combo', basePrice: 100, isVeg: true }
  ],
  'Kerala Coastal': [
    { name: 'Malabar Chicken Fry Basket', basePrice: 210, isVeg: false },
    { name: 'Fluffy Lace Appams (3 Pcs)', basePrice: 45, isVeg: true },
    { name: 'Spicy Kerala Fish Curry', basePrice: 320, isVeg: false },
    { name: 'Traditional Kerala Prawn Roast', basePrice: 350, isVeg: false },
    { name: 'Coconut Milk-Based Vegetable Stew', basePrice: 150, isVeg: true }
  ]
};

const seed = async () => {
  const client = await pool.connect();
  try {
    console.log('🌱 Seeding database...');
    const hash = await bcrypt.hash('password123', 12);

    // ── 1. Wipe existing records Safely without destroying tables ────────────────
    console.log('  🗑️  Wiping existing records...');
    try {
      await client.query(`
        TRUNCATE TABLE
          withdrawal_requests, driver_earnings, notifications, reviews,
          coupons, order_status_history, order_items, orders,
          delivery_agents, menu_items, categories, restaurants, addresses, users
        RESTART IDENTITY CASCADE;
      `);
    } catch (truncateErr) {
      if (truncateErr.code === '42P01') {
        console.log('  ⚠️  Some tables missing; falling back to core table cleanup...');
        await client.query(`
          TRUNCATE TABLE
            delivery_agents, menu_items, categories, restaurants, addresses, users
          RESTART IDENTITY CASCADE;
        `);
      } else {
        throw truncateErr;
      }
    }
    console.log('  ✓ Table data cleared safely.');

    // ── 2. Users & Core Entities ───────────────────────────────────────────────
    const adminId    = crypto.randomUUID();
    const ownerId    = crypto.randomUUID();
    const owner2Id   = crypto.randomUUID();
    const customerId = crypto.randomUUID();
    const agentId    = crypto.randomUUID();

    await client.query(`
      INSERT INTO users (id, email, password_hash, full_name, phone, role, email_verified) VALUES
        ($1, 'admin@foodash.com',      $6, 'Admin User',   '+91-9000000001', 'admin',            TRUE),
        ($2, 'restaurant@foodash.com', $6, 'Rahul Sharma', '+91-9000000002', 'restaurant_owner', TRUE),
        ($3, 'customer@foodash.com',   $6, 'Priya Verma',  '+91-9000000003', 'customer',         TRUE),
        ($4, 'driver@foodash.com',     $6, 'Amit Kumar',   '+91-9000000004', 'delivery_agent',   TRUE),
        ($5, 'rahul2@foodash.com',     $6, 'Vikram Nair',  '+91-9000000005', 'restaurant_owner', TRUE)
    `, [adminId, ownerId, customerId, agentId, owner2Id, hash]);

    await client.query(`
      INSERT INTO delivery_agents (user_id, vehicle_type, vehicle_number, is_verified)
      VALUES ($1, 'bike', 'BR01AB1234', TRUE)
    `, [agentId]);

    console.log('  ✓ Users and delivery agent profiles initialized');

    // ── 3. Restaurant Configurations (Expanded Footprint) ──────────────────────
    const restaurantData = [
      // PATNA
      { name: 'Spice Garden',            desc: 'Authentic North Indian cuisine with rich flavors and fresh ingredients.',    cuisine: 'North Indian', addr: 'MG Road, Ashok Rajpath',            city: 'Patna',     state: 'Bihar',         pin: '800001', lat: 25.5941, lng: 85.1376, fee: 30, time: 35, min: 150, radius: 8,  rating: 4.3, ratings: 128,  priceTier: 'MID' },
      { name: 'Pizza Planet',             desc: 'New York style pizzas baked in wood-fired ovens with premium toppings.',    cuisine: 'Pizza',        addr: 'Fraser Road',                                city: 'Patna',     state: 'Bihar',         pin: '800001', lat: 25.5950, lng: 85.1400, fee: 49, time: 40, min: 200, radius: 10, rating: 4.1, ratings: 95,   priceTier: 'MID' },
      { name: 'Biryani Bowl',             desc: 'Hyderabadi dum biryani and kebabs made with the finest basmati rice.',        cuisine: 'Biryani',      addr: 'Boring Road, Near Patna Zoo',         city: 'Patna',     state: 'Bihar',         pin: '800013', lat: 25.5941, lng: 85.1333, fee: 20, time: 30, min: 100, radius: 8,  rating: 4.5, ratings: 212,  priceTier: 'BUDGET' },
      { name: 'Keventers Patna Central', desc: 'Legendary milkshakes, cold coffees, and delectable sliced desserts.',           cuisine: 'Desserts & Shakes', addr: 'Frazer Road, Near Youth Hostel',       city: 'Patna',     state: 'Bihar',         pin: '800001', lat: 25.6010, lng: 85.1380, fee: 25, time: 20, min: 100, radius: 6,  rating: 4.4, ratings: 182,  priceTier: 'MID' },
      
      // SURAT
      { name: 'Surti Locho Junction',    desc: 'Authentic steaming hot Locho, Khaman, and local Gujarati farsan items.',      cuisine: 'Gujarati',     addr: 'Ghod Dod Road',                              city: 'Surat',     state: 'Gujarat',       pin: '395007', lat: 21.1702, lng: 72.8311, fee: 15, time: 25, min: 100, radius: 8,  rating: 4.7, ratings: 310,  priceTier: 'BUDGET' },
      { name: 'The Tapi Bistro',          desc: 'Sizzlers, thick shakes, and mocktails overlooking a gorgeous terrace.',        cuisine: 'Continental',  addr: 'Adajan Gam',                                 city: 'Surat',     state: 'Gujarat',       pin: '395009', lat: 21.1850, lng: 72.8100, fee: 40, time: 35, min: 250, radius: 10, rating: 4.2, ratings: 145,  priceTier: 'MID' },
      { name: 'Burger Club Surat',       desc: 'Juicy customized grilled burgers, crispy sides, and dynamic dipping options.', cuisine: 'Fast Food',    addr: 'Piplod main road',                            city: 'Surat',     state: 'Gujarat',       pin: '395007', lat: 21.1645, lng: 72.7842, fee: 30, time: 25, min: 120, radius: 8,  rating: 4.3, ratings: 219,  priceTier: 'BUDGET' },
      { name: 'The Shake Factory Surat', desc: 'Waffles, premium milkshakes, and sundae jars loaded with toppings.',           cuisine: 'Desserts & Shakes', addr: 'Dumas Road, Near VR Mall',               city: 'Surat',     state: 'Gujarat',       pin: '395007', lat: 21.1440, lng: 72.7750, fee: 25, time: 22, min: 150, radius: 7,  rating: 4.5, ratings: 180,  priceTier: 'MID' },

      // DELHI
      { name: 'Moti Mahal Delhi',        desc: 'Home of the original Butter Chicken since 1947. A Delhi institution.',        cuisine: 'North Indian', addr: 'Daryaganj, Near Red Fort',            city: 'Delhi',     state: 'Delhi',         pin: '110006', lat: 28.6469, lng: 77.2358, fee: 35, time: 40, min: 200, radius: 12, rating: 4.6, ratings: 532,  priceTier: 'PREMIUM' },
      { name: "Domino's Connaught Place", desc: "Fresh pizzas delivered hot. America's favorite pizza brand.",                cuisine: 'Pizza',        addr: 'Connaught Place, Inner Circle',       city: 'Delhi',     state: 'Delhi',         pin: '110001', lat: 28.6315, lng: 77.2167, fee: 40, time: 35, min: 150, radius: 5,  rating: 3.9, ratings: 847,  priceTier: 'MID' },
      { name: 'Biryani Blues Delhi',          desc: 'Flavorful biryanis with a variety of regional styles and rich gravies.',       cuisine: 'Biryani',      addr: 'Saket, Near Select Citywalk Mall',     city: 'Delhi',     state: 'Delhi',         pin: '110017', lat: 28.5244, lng: 77.2100, fee: 30, time: 30, min: 120, radius: 10, rating: 4.4, ratings: 290,  priceTier: 'MID' },
      { name: "Starbucks India",                 desc: 'Premium global coffee chain with signature brews, pastries, and light bites.', cuisine: 'Cafe & Bakery', addr: 'Connaught Place, Outer Circle',       city: 'Delhi',     state: 'Delhi',         pin: '110001', lat: 28.6300, lng: 77.2200, fee: 25, time: 20, min: 100, radius: 5,  rating: 4.2, ratings: 410,  priceTier: 'PREMIUM' },
      { name: 'Karim’s Delhi',                     desc: 'Legendary Mughlai dishes, succulent kebabs, and rich gravies since 1913.',      cuisine: 'Mughlai',      addr: 'Jama Masjid, Old Delhi',                  city: 'Delhi',     state: 'Delhi',         pin: '110006', lat: 28.6500, lng: 77.2330, fee: 30, time: 35, min: 150, radius: 10, rating: 4.5, ratings: 1200, priceTier: 'PREMIUM' },
      { name: 'Al Jawahar',               desc: 'Iconic Old Delhi restaurant serving Mughlai cuisine since 1947.',               cuisine: 'Mughlai',      addr: 'Matia Mahal, Jama Masjid',            city: 'Delhi',     state: 'Delhi',         pin: '110006', lat: 28.6507, lng: 77.2333, fee: 25, time: 45, min: 150, radius: 6,  rating: 4.4, ratings: 389,  priceTier: 'MID' },
      { name: 'Chai Point CP',            desc: 'Freshly brewed single-origin tea, dynamic filter coffees, and hot Indian snacks.', cuisine: 'Fast Food', addr: 'Radial Road 4, Connaught Place',      city: 'Delhi',     state: 'Delhi',         pin: '110001', lat: 28.6299, lng: 77.2201, fee: 20, time: 20, min: 80,  radius: 6,  rating: 4.2, ratings: 1104, priceTier: 'BUDGET' },

      // MUMBAI
      { name: 'Trishna',                  desc: 'Legendary seafood restaurant in Fort. Famous for butter-garlic crabs.',      cuisine: 'Seafood',      addr: 'Sai Baba Marg, Fort',                  city: 'Mumbai',    state: 'Maharashtra',   pin: '400001', lat: 18.9322, lng: 72.8354, fee: 60, time: 50, min: 300, radius: 8,  rating: 4.7, ratings: 1203, priceTier: 'LUXURY' },
      { name: 'Bademiya',                    desc: 'Iconic late-night street food stall serving succulent kebabs and rolls.',      cuisine: 'Fast Food',    addr: 'Colaba Causeway',                       city: 'Mumbai',    state: 'Maharashtra',   pin: '400001', lat: 18.9220, lng: 72.8300, fee: 15, time: 20, min: 80,  radius: 5,  rating: 4.5, ratings: 890,  priceTier: 'BUDGET' },
      { name: 'Theobroma Bandra',                 desc: 'Gourmet bakery and cafe with decadent brownies, pastries, and artisanal coffees.', cuisine: 'Cafe & Bakery', addr: 'Bread West, Linking Road',             city: 'Mumbai',    state: 'Maharashtra',   pin: '400050', lat: 19.0600, lng: 72.8350, fee: 30, time: 25, min: 150, radius: 7,  rating: 4.6, ratings: 1020, priceTier: 'MID' },
      { name: 'Pizza by the Bay',          desc: 'Thin-crust pizzas with a stunning view of Marine Drive.',                    cuisine: 'Pizza',        addr: 'Marine Drive, Nariman Point',         city: 'Mumbai',    state: 'Maharashtra',   pin: '400021', lat: 18.9258, lng: 72.8236, fee: 50, time: 40, min: 250, radius: 7,  rating: 4.2, ratings: 445,  priceTier: 'PREMIUM' },
      { name: 'Cafe Madras Matunga',                 desc: 'Iconic South Indian vegetarian restaurant serving authentic dosas and filter coffee.', cuisine: 'South Indian', addr: 'Matunga East, Near Railway Station', city: 'Mumbai',    state: 'Maharashtra',   pin: '400019', lat: 19.0140, lng: 72.8540, fee: 20, time: 30, min: 100, radius: 8,  rating: 4.5, ratings: 780,  priceTier: 'BUDGET' },
      { name: 'Sardar Biryani House',      desc: 'Authentic Hyderabadi dum biryani made fresh daily.',                          cuisine: 'Biryani',      addr: 'Grant Road East',                      city: 'Mumbai',    state: 'Maharashtra',   pin: '400007', lat: 18.9609, lng: 72.8198, fee: 30, time: 35, min: 120, radius: 10, rating: 4.4, ratings: 678,  priceTier: 'MID' },
      { name: 'Cream Stone Bandra',        desc: 'Premium customizable stone-crafted ice creams topped with fresh fruits and nuts.', cuisine: 'Desserts & Shakes', addr: 'Linking Road, Bandra West',        city: 'Mumbai',    state: 'Maharashtra',   pin: '400050', lat: 19.0601, lng: 72.8359, fee: 35, time: 25, min: 150, radius: 7,  rating: 4.6, ratings: 934,  priceTier: 'MID' },

      // BANGALORE
      { name: 'MTR 1924',                  desc: "Mavalli Tiffin Room — Bangalore's most iconic South Indian breakfast.",       cuisine: 'South Indian', addr: 'Lalbagh Road, Basavanagudi',           city: 'Bangalore', state: 'Karnataka',     pin: '560004', lat: 12.9468, lng: 77.5748, fee: 20, time: 30, min: 100, radius: 8,  rating: 4.8, ratings: 2341, priceTier: 'BUDGET' },
      { name: 'Vidyarthi Bhavan',                 desc: 'Legendary South Indian eatery in Gandhi Bazaar, famous for crispy masala dosas.', cuisine: 'South Indian', addr: 'Gandhi Bazaar, Basavanagudi',           city: 'Bangalore', state: 'Karnataka',     pin: '560004', lat: 12.9450, lng: 77.5710, fee: 15, time: 25, min: 80,  radius: 6,  rating: 4.7, ratings: 1987, priceTier: 'BUDGET' },
      { name: 'Empire Restaurant',          desc: "Bangalore's beloved kebab and biryani chain. Open late night.",               cuisine: 'Biryani',      addr: 'Church Street, MG Road',              city: 'Bangalore', state: 'Karnataka',     pin: '560001', lat: 12.9758, lng: 77.6066, fee: 25, time: 35, min: 120, radius: 10, rating: 4.3, ratings: 1876, priceTier: 'MID' },
      { name: 'The Pancake Company',                 desc: 'Fluffy pancakes, waffles, and all-day breakfast delights.',                    cuisine: 'Cafe & Bakery', addr: 'Brigade Road',                               city: 'Bangalore', state: 'Karnataka',     pin: '560001', lat: 12.9716, lng: 77.5946, fee: 30, time: 25, min: 150, radius: 7,  rating: 4.5, ratings: 765,  priceTier: 'MID' },
      { name: 'Barbeque Nation Indiranagar', desc: 'Sizzling hot skewers on your table along with dynamic buffet assortments.', cuisine: 'North Indian', addr: '100 Feet Road, Indiranagar',           city: 'Bangalore', state: 'Karnataka',     pin: '560038', lat: 12.9719, lng: 77.6412, fee: 40, time: 45, min: 400, radius: 8,  rating: 4.5, ratings: 1520, priceTier: 'PREMIUM' },
      { name: 'The Glen’s Bakehouse',     desc: 'Artisanal coffee, famous red velvet cupcakes, and rustic sourdough breakfast slices.', cuisine: 'Cafe & Bakery', addr: 'Toit Road, Indiranagar',             city: 'Bangalore', state: 'Karnataka',     pin: '560038', lat: 12.9782, lng: 77.6440, fee: 30, time: 25, min: 150, radius: 6,  rating: 4.4, ratings: 712,  priceTier: 'MID' },

      // HYDERABAD
      { name: 'Paradise Restaurant',       desc: 'The original Hyderabadi dum biryani. Paradise since 1953.',                    cuisine: 'Biryani',      addr: 'Secunderabad, MG Road',               city: 'Hyderabad', state: 'Telangana',     pin: '500003', lat: 17.4399, lng: 78.4983, fee: 30, time: 40, min: 150, radius: 12, rating: 4.6, ratings: 3421, priceTier: 'MID' },
      { name: 'Ohri’s Tansen',                     desc: 'Iconic restaurant with a regal ambiance serving traditional Hyderabadi cuisine.', cuisine: 'Awadhi Mughlai', addr: 'Basheer Bagh, Near State Central Library', city: 'Hyderabad', state: 'Telangana',     pin: '500004', lat: 17.4190, lng: 78.4810, fee: 35, time: 45, min: 200, radius: 10, rating: 4.5, ratings: 2100, priceTier: 'PREMIUM' },
      { name: 'Bawarchi',                     desc: 'Famous for Hyderabadi biryani and Iranian chai.',                              cuisine: 'Biryani',      addr: 'RTC Cross Roads, Musheerabad',        city: 'Hyderabad', state: 'Telangana',     pin: '500020', lat: 17.4156, lng: 78.4891, fee: 20, time: 35, min: 100, radius: 10, rating: 4.5, ratings: 2876, priceTier: 'BUDGET' },
      { name: 'Chutneys Jubilee Hills',   desc: 'Famous multi-variety chutneys served alongside master grade steaming Ghee Idlis.', cuisine: 'South Indian', addr: 'Road No 36, Jubilee Hills',           city: 'Hyderabad', state: 'Telangana',     pin: '500033', lat: 17.4290, lng: 78.4062, fee: 35, time: 28, min: 150, radius: 8,  rating: 4.4, ratings: 1205, priceTier: 'MID' },

      // CHENNAI
      { name: 'Saravana Bhavan',            desc: 'World-famous South Indian vegetarian cuisine.',                               cuisine: 'South Indian', addr: 'Nelson Manickam Road, Aminjikarai',   city: 'Chennai',   state: 'Tamil Nadu',    pin: '600029', lat: 13.0735, lng: 80.2131, fee: 25, time: 30, min: 100, radius: 8,  rating: 4.5, ratings: 1654, priceTier: 'BUDGET' },
      { name: 'Murugan Idli Shop',                 desc: 'Iconic Chennai eatery specializing in soft idlis, crispy vadas, and flavorful chutneys.', cuisine: 'South Indian', addr: 'Loyola College Road, Nungambakkam', city: 'Chennai',   state: 'Tamil Nadu',    pin: '600034', lat: 13.0610, lng: 80.2410, fee: 20, time: 25, min: 80,  radius: 6,  rating: 4.6, ratings: 980,  priceTier: 'BUDGET' },
      { name: 'Domino’s Chennai',                     desc: "Fresh pizzas delivered hot. America's favorite pizza brand.",                cuisine: 'Pizza',        addr: 'Anna Salai, Teynampet',                     city: 'Chennai',   state: 'Tamil Nadu',    pin: '600018', lat: 13.0350, lng: 80.2200, fee: 40, time: 35, min: 150, radius: 5,  rating: 3.9, ratings: 847,  priceTier: 'MID' },
      { name: 'Reader’s Cafe',                     desc: 'Cozy cafe with a literary theme, serving continental dishes and artisanal coffees.', cuisine: 'Cafe & Bakery', addr: 'Elliot’s Beach, Besant Nagar',          city: 'Chennai',   state: 'Tamil Nadu',    pin: '600090', lat: 13.0100, lng: 80.2700, fee: 30, time: 25, min: 150, radius: 7,  rating: 4.5, ratings: 765,  priceTier: 'MID' },
      { name: 'Anjappar Chettinad',       desc: 'Authentic spice-heavy Chettinad non-veg configurations and local coastal prawns.', cuisine: 'Seafood',      addr: 'Nungambakkam High Road',              city: 'Chennai',   state: 'Tamil Nadu',    pin: '600034', lat: 13.0612, lng: 80.2415, fee: 35, time: 35, min: 180, radius: 9,  rating: 4.3, ratings: 980,  priceTier: 'MID' },
      { name: 'Writer’s Cafe',            desc: 'Gourmet thin-crust pizzas, continental grid bakes, and single-origin coffees.', cuisine: 'Pizza',        addr: 'Peters Road, Gopalapuram',            city: 'Chennai',   state: 'Tamil Nadu',    pin: '600086', lat: 13.0515, lng: 80.2542, fee: 30, time: 25, min: 120, radius: 7,  rating: 4.6, ratings: 540,  priceTier: 'MID' },

      // KOLKATA
      { name: 'Peter Cat',                  desc: "Kolkata's legendary Chelo Kebab and Continental cuisine since 1975.",         cuisine: 'Continental',  addr: 'Park Street',                                city: 'Kolkata',   state: 'West Bengal',   pin: '700016', lat: 22.5485, lng: 88.3529, fee: 40, time: 45, min: 200, radius: 8,  rating: 4.5, ratings: 1987, priceTier: 'PREMIUM' },
      { name: 'Flurys',                     desc: "Kolkata's iconic tearoom with a legacy of pastries, breakfast, and high tea.", cuisine: 'Cafe & Bakery', addr: 'Park Street, Near Metro Station',          city: 'Kolkata',   state: 'West Bengal',   pin: '700016', lat: 22.5480, lng: 88.3520, fee: 30, time: 25, min: 150, radius: 7,  rating: 4.6, ratings: 1650, priceTier: 'PREMIUM' },
      { name: 'Bhojohori Manna',                 desc: "Authentic Bengali cuisine with a homely touch. Must-try: Kosha Mangsho and Chingri Malai Curry.", cuisine: 'Bengali',       addr: 'Raja Basanta Roy Road, Ballygunge', city: 'Kolkata',   state: 'West Bengal',   pin: '700029', lat: 22.5345, lng: 88.3610, fee: 25, time: 30, min: 120, radius: 8,  rating: 4.7, ratings: 1340, priceTier: 'MID' },
      { name: 'Arsalan',                    desc: "Kolkata's best Awadhi biryani with the signature potato.",                    cuisine: 'Biryani',      addr: 'Park Circus, Ripon Street',           city: 'Kolkata',   state: 'West Bengal',   pin: '700017', lat: 22.5441, lng: 88.3631, fee: 30, time: 40, min: 150, radius: 10, rating: 4.6, ratings: 2134, priceTier: 'MID' },
      { name: 'Aminia Restaurant',        desc: 'Traditional royal Mughlai gravies, soft chapatis, and legendary mutton rezala.', cuisine: 'Mughlai',      addr: 'Chinar Park, Rajarhat',               city: 'Kolkata',   state: 'West Bengal',   pin: '700157', lat: 22.6180, lng: 88.4410, fee: 35, time: 35, min: 120, radius: 8,  rating: 4.4, ratings: 1420, priceTier: 'MID' },

      // PUNE
      { name: 'Vaishali',                    desc: "Pune's iconic South Indian restaurant on FC Road since 1957.",                cuisine: 'South Indian', addr: 'FC Road, Deccan Gymkhana',            city: 'Pune',      state: 'Maharashtra',   pin: '411004', lat: 18.5176, lng: 73.8377, fee: 20, time: 30, min: 100, radius: 8,  rating: 4.4, ratings: 1432, priceTier: 'BUDGET' },
      { name: 'Burger House Camp',        desc: 'Old-school giant fast food burgers, crispy chicken fingers, and dynamic fries.', cuisine: 'Fast Food',    addr: 'East Street, Pune Camp',               city: 'Pune',      state: 'Maharashtra',   pin: '411001', lat: 18.5122, lng: 73.8810, fee: 25, time: 20, min: 100, radius: 7,  rating: 4.5, ratings: 890,  priceTier: 'BUDGET' },
      { name: 'Flambos Bistro',           desc: 'Gourmet continental sizzlers, pastas, and custom chocolate mud shakes.',      cuisine: 'Continental',  addr: 'Bund Garden Road',                     city: 'Pune',      state: 'Maharashtra',   pin: '411001', lat: 18.5345, lng: 73.8790, fee: 40, time: 35, min: 250, radius: 9,  rating: 4.2, ratings: 310,  priceTier: 'MID' },

      // AHMEDABAD
      { name: 'Agashiye',                    desc: 'Rooftop restaurant serving authentic Gujarati thali. A must-visit.',          cuisine: 'Gujarati',     addr: 'House of MG, Lal Darwaja',            city: 'Ahmedabad', state: 'Gujarat',       pin: '380001', lat: 23.0225, lng: 72.5714, fee: 35, time: 40, min: 200, radius: 10, rating: 4.7, ratings: 876,  priceTier: 'LUXURY' },
      { name: 'The Pizza Zone',           desc: 'Unlimited gourmet pizza configurations running with customized garlic stix.', cuisine: 'Pizza',        addr: 'C G Road, Navrangpura',               city: 'Ahmedabad', state: 'Gujarat',       pin: '380009', lat: 23.0340, lng: 72.5620, fee: 30, time: 30, min: 150, radius: 8,  rating: 4.1, ratings: 620,  priceTier: 'MID' },
      { name: 'Gwalia Sweets & Cafe',     desc: 'Traditional North Indian snacks, chole bhature, and premium milk desserts.',  cuisine: 'North Indian', addr: 'Bodakdev, S G Highway',               city: 'Ahmedabad', state: 'Gujarat',       pin: '380054', lat: 23.0415, lng: 72.5110, fee: 25, time: 25, min: 100, radius: 7,  rating: 4.3, ratings: 430,  priceTier: 'BUDGET' },

      // JAIPUR
      { name: 'Chokhi Dhani Heritage',      desc: 'Ethnic village theme layout providing world-famous Daal Baati Churma tracks.', cuisine: 'Rajasthani',   addr: 'Tonk Road via Vatika',                        city: 'Jaipur',    state: 'Rajasthan',     pin: '302022', lat: 26.7690, lng: 75.8456, fee: 50, time: 50, min: 300, radius: 15, rating: 4.8, ratings: 2901, priceTier: 'PREMIUM' },
      { name: 'The Anokhi Cafe',            desc: 'Organic farm-to-table continental salads, specialized brews, and carrot cakes.', cuisine: 'Cafe & Bakery', addr: 'Prithviraj Road, C Scheme',                 city: 'Jaipur',    state: 'Rajasthan',     pin: '302005', lat: 26.9082, lng: 75.8051, fee: 30, time: 30, min: 150, radius: 8,  rating: 4.5, ratings: 412,  priceTier: 'MID' },
      { name: 'Niroos Restaurant',        desc: 'Since 1949, serving iconic Rajasthani Laal Maas and North Indian gravies.',   cuisine: 'Rajasthani',   addr: 'MI Road, Jayanti Market',             city: 'Jaipur',    state: 'Rajasthan',     pin: '302001', lat: 26.9215, lng: 75.8142, fee: 40, time: 35, min: 200, radius: 10, rating: 4.6, ratings: 1105, priceTier: 'PREMIUM' },

      // LUCKNOW
      { name: 'Tunday Kababi',               desc: 'World renowned legendary melt-in-the-mouth Galouti kebabs since 1905.',        cuisine: 'Awadhi Mughlai', addr: 'Aminabad Market Area',                      city: 'Lucknow',   state: 'Uttar Pradesh', pin: '226018', lat: 26.8415, lng: 80.9261, fee: 25, time: 35, min: 120, radius: 10, rating: 4.9, ratings: 4892, priceTier: 'BUDGET' },
      { name: 'Awadh Darbar',                    desc: 'Traditional Awadhi thali meals with rich gravies and fragrant rice.',          cuisine: 'Awadhi',       addr: 'Gomti Nagar, Near Ambedkar Park',         city: 'Lucknow',   state: 'Uttar Pradesh', pin: '226010', lat: 26.8500, lng: 80.9500, fee: 30, time: 40, min: 150, radius: 8,  rating: 4.6, ratings: 2100, priceTier: 'MID' },
      { name: 'Idris Biryani',            desc: 'Famous open-flame clay pot cooked mutton dum biryani with intense Awadhi roots.', cuisine: 'Biryani',      addr: 'Chowk Area, Near Akbari Gate',         city: 'Lucknow',   state: 'Uttar Pradesh', pin: '226003', lat: 26.8640, lng: 80.9085, fee: 20, time: 40, min: 100, radius: 8,  rating: 4.7, ratings: 1530, priceTier: 'BUDGET' },
      { name: 'The Hazelnut Factory',     desc: 'Premium modern cafe serving artisanal bakery slices, cold brews, and shakes.', cuisine: 'Cafe & Bakery', addr: 'Gomti Nagar, Near Manoj Pandey Chauraha', city: 'Lucknow',   state: 'Uttar Pradesh', pin: '226010', lat: 26.8522, lng: 80.9940, fee: 35, time: 25, min: 150, radius: 7,  rating: 4.6, ratings: 640,  priceTier: 'MID' },

      // CHANDIGARH
      { name: 'Pal Dhaba Sector 28',         desc: 'Classic highway-style robust Punjabi preparations, Butter Chicken, and Keema.', cuisine: 'North Indian', addr: 'SCO 120, Sector 28 D',                        city: 'Chandigarh', state: 'Punjab',        pin: '160028', lat: 30.7259, lng: 76.8041, fee: 35, time: 35, min: 180, radius: 9,  rating: 4.6, ratings: 1340, priceTier: 'MID' },
      { name: 'Gopal’s Sweets 35',        desc: 'Traditional high-grade evening chat snacks, fast food burger chains, and sweets.', cuisine: 'Fast Food',    addr: 'SCO 461, Sector 35 C',                city: 'Chandigarh', state: 'Punjab',        pin: '160035', lat: 30.7230, lng: 76.7680, fee: 20, time: 20, min: 100, radius: 8,  rating: 4.4, ratings: 1105, priceTier: 'BUDGET' },
      { name: 'The Brooklyn Pizza Co.',   desc: 'Authentic deep-dish pizzas loaded with premium mozzarella and fresh herbs.', cuisine: 'Pizza',        addr: 'Inner Market, Sector 9 D',            city: 'Chandigarh', state: 'Punjab',        pin: '160009', lat: 30.7440, lng: 76.7910, fee: 40, time: 30, min: 200, radius: 7,  rating: 4.3, ratings: 280,  priceTier: 'MID' },

      // BHOPAL
      { name: 'Jadooghar Comforts',          desc: 'Signature Bhopali Rezala gravies, locally ground spices, and Poha variations.', cuisine: 'North Indian', addr: 'Arera Colony near link road',                  city: 'Bhopal',    state: 'Madhya Pradesh', pin: '462016', lat: 23.2194, lng: 77.4361, fee: 20, time: 30, min: 100, radius: 8,  rating: 4.3, ratings: 512,  priceTier: 'MID' },
      { name: 'Zam Zam Fast Food',        desc: 'Famous non-veg Mughlai chicken tikkas, rolls, and rich segment biryanis.',    cuisine: 'Mughlai',      addr: 'Peer Gate Area, Old Bhopal',          city: 'Bhopal',    state: 'Madhya Pradesh', pin: '462001', lat: 23.2595, lng: 77.4020, fee: 25, time: 28, min: 120, radius: 9,  rating: 4.5, ratings: 1320, priceTier: 'BUDGET' },
      { name: 'Bakes & Shakes MP Nagar',  desc: 'Thick blended chocolate shakes, artisan waffles, and quick evening snacks.',  cuisine: 'Desserts & Shakes', addr: 'Zone 1, Maharana Pratap Nagar',         city: 'Bhopal',    state: 'Madhya Pradesh', pin: '462011', lat: 23.2325, lng: 77.4320, fee: 30, time: 22, min: 100, radius: 7,  rating: 4.2, ratings: 410,  priceTier: 'MID' },

      // KOCHI
      { name: 'Kashi Art Cafe',              desc: 'Exquisite custom roasted western pour-overs, sourdoughs, and coastal pies.', cuisine: 'Cafe & Bakery', addr: 'Burgher Street, Fort Kochi',                  city: 'Kochi',     state: 'Kerala',        pin: '682001', lat:  9.9679, lng:  76.2431, fee: 40, time: 25, min: 130, radius: 7,  rating: 4.7, ratings: 871,  priceTier: 'MID' },
      { name: 'Oceanos Restaurant',          desc: 'Traditional Kerala fish molee, dynamic prawn fry setups, and appam pairs.', cuisine: 'Kerala Coastal', addr: 'Elphinstone Road, Fort Kochi',                city: 'Kochi',     state: 'Kerala',        pin: '682001', lat:  9.9650, lng:  76.2410, fee: 35, time: 40, min: 200, radius: 8,  rating: 4.5, ratings: 642,  priceTier: 'MID' },
      { name: 'Paragon Restaurant Kochi', desc: 'World-famous Malabar chicken biryani, soft parottas, and fish mango curries.', cuisine: 'Biryani',      addr: 'Lulu Mall Food Court, Edappally',     city: 'Kochi',     state: 'Kerala',        pin: '682024', lat: 10.0275, lng:  76.3080, fee: 30, time: 35, min: 150, radius: 10, rating: 4.8, ratings: 2105, priceTier: 'MID' },

      // INDORE
      { name: 'Chappan Dukan Express',     desc: 'The ultimate Indore street food cluster: hot poha jalebi, patties, and locho variants.', cuisine: 'Gujarati', addr: 'New Palasia, Chappan Dukan',         city: 'Indore',    state: 'Madhya Pradesh', pin: '452001', lat: 22.7244, lng: 75.8839, fee: 15, time: 18, min: 80,  radius: 6,  rating: 4.9, ratings: 3820, priceTier: 'BUDGET' },
      { name: 'Guru Kripa Balham',         desc: 'Indore’s favorite massive North Indian pure veg thalis and paneer butter masala.', cuisine: 'North Indian', addr: 'Sarwate Bus Stand Road',                  city: 'Indore',    state: 'Madhya Pradesh', pin: '452001', lat: 22.7135, lng: 75.8680, fee: 25, time: 30, min: 120, radius: 8,  rating: 4.6, ratings: 1940, priceTier: 'BUDGET' },
      { name: 'The Ring Road Bistro',      desc: 'Sizzlers, continuous garlic bread lines, and rich cold chocolate shakes.',    cuisine: 'Continental',  addr: 'Vijay Nagar Square',                  city: 'Indore',    state: 'Madhya Pradesh', pin: '452010', lat: 22.7530, lng: 75.8910, fee: 35, time: 32, min: 200, radius: 9,  rating: 4.3, ratings: 620,  priceTier: 'MID' },

      // BHUBANESWAR
      { name: 'Odisha Hotel',             desc: 'Authentic traditional Odia dalma, mustard fish curries, and chenapoda sweets.', cuisine: 'Seafood',      addr: 'Sahid Nagar, Near Durga Mandap',       city: 'Bhubaneswar', state: 'Odisha',       pin: '751007', lat: 20.2885, lng: 85.8435, fee: 25, time: 35, min: 130, radius: 8,  rating: 4.7, ratings: 940,  priceTier: 'MID' },
      { name: 'The Smokin’ Slice',         desc: 'Fresh hand-tossed gourmet cheesy pizzas and loaded garlic breadstix side chains.', cuisine: 'Pizza',        addr: 'Patia, Near KIIT Square',             city: 'Bhubaneswar', state: 'Odisha',       pin: '751024', lat: 20.3530, lng: 85.8190, fee: 35, time: 28, min: 150, radius: 7,  rating: 4.2, ratings: 480,  priceTier: 'MID' },
      { name: 'Biryani Box Patia',         desc: 'Hyderabadi style clay-pot layers and roasted chicken seekh kebabs.',          cuisine: 'Biryani',      addr: 'Infocity Road, Patia',                city: 'Bhubaneswar', state: 'Odisha',       pin: '751024', lat: 20.3590, lng: 85.8230, fee: 30, time: 30, min: 120, radius: 8,  rating: 4.4, ratings: 710,  priceTier: 'BUDGET' },

      // GUWAHATI
      { name: 'Paradise Cafeteria',        desc: 'Traditional Assamese thalis, specialized coastal fish, and duck curry platforms.', cuisine: 'Kerala Coastal', addr: 'Maniram Dewan Road, Silpukhuri',      city: 'Guwahati',  state: 'Assam',         pin: '781003', lat: 26.1832, lng: 91.7625, fee: 30, time: 40, min: 150, radius: 9,  rating: 4.6, ratings: 820,  priceTier: 'MID' },
      { name: 'The Momoland Burger Hub',   desc: 'Gourmet street style crisp chicken burgers, large peri peri fries, and dips.', cuisine: 'Fast Food',    addr: 'GS Road, Christian Basti',            city: 'Guwahati',  state: 'Assam',         pin: '781005', lat: 26.1550, lng: 91.7810, fee: 20, time: 22, min: 100, radius: 7,  rating: 4.5, ratings: 1240, priceTier: 'BUDGET' },
      { name: 'The TerraMay Cafe',         desc: 'Artisanal cold brew coffees, breakfast egg sourdoughs, and walnut cake wedges.', cuisine: ['Cafe & Bakery','Desserts & Shakes'], addr: 'G S Road, Bhangagarh',                city: 'Guwahati',  state: 'Assam',         pin: '781005', lat: 26.1610, lng: 91.7745, fee: 35, time: 25, min: 150, radius: 6,  rating: 4.4, ratings: 390,  priceTier: 'MID' },

      // VISAKHAPATNAM (VIZAG)
      { name: 'Sea Inn (Raju Gari Dhaba)', desc: 'Famous dynamic fiery coastal Andhra spicy prawns and local fish curry variants.', cuisine: ['Seafood','South Indian'],      addr: 'Beach Road, J-Square',                 city: 'Visakhapatnam', state: 'Andhra Pradesh', pin: '530017', lat: 17.7215, lng: 83.3235, fee: 40, time: 35, min: 200, radius: 10, rating: 4.7, ratings: 1640, priceTier: 'MID' },
      { name: 'Alpha Hotel Biryani',       desc: 'Traditional local style basmati layers served along with raita combinations.', cuisine: 'Biryani',      addr: 'Jagadamba Junction Area',              city: 'Visakhapatnam', state: 'Andhra Pradesh', pin: '530020', lat: 17.7122, lng: 83.3030, fee: 25, time: 30, min: 100, radius: 8,  rating: 4.3, ratings: 1120, priceTier: 'BUDGET' },
      { name: 'Baker’s Castle Vizag',     desc: 'Premium waffle tracks, thick vanilla shakes, and fresh chocolate cake slices.', cuisine: 'Desserts & Shakes', addr: 'Siripuram Junction',                  city: 'Visakhapatnam', state: 'Andhra Pradesh', pin: '530003', lat: 17.7290, lng: 83.3160, fee: 30, time: 20, min: 120, radius: 7,  rating: 4.5, ratings: 510,  priceTier: 'MID' },

      // RANCHI
      { name: 'The Yellow Sapphire',       desc: 'Elegant premium North Indian butter chicken configurations and hand-patted rotis.', cuisine: 'North Indian', addr: 'Main Road, Near Hindpiri',             city: 'Ranchi',    state: 'Jharkhand',     pin: '834001', lat: 23.3642, lng: 85.3248, fee: 35, time: 35, min: 200, radius: 8,  rating: 4.4, ratings: 540,  priceTier: 'PREMIUM' },
      { name: 'Kaveri Restaurant',         desc: 'Ranchi’s most beloved legendary pure veg executive thalis and fast food snacks.', cuisine: 'Fast Food',    addr: 'Gel Church Complex, Main Road',       city: 'Ranchi',    state: 'Jharkhand',     pin: '834001', lat: 23.3610, lng: 85.3260, fee: 20, time: 25, min: 120, radius: 8,  rating: 4.6, ratings: 1940, priceTier: 'MID' },

      // VARANASI
      { name: 'Kashi Chat Bhandar Specials', desc: 'World-famous authentic Tamatar Chat, Palak Patta Chat, and spiced evening snacks.', cuisine: 'Fast Food',    addr: 'Godowlia Crossing, Near Dashashwamedh Ghat', city: 'Varanasi',  state: 'Uttar Pradesh', pin: '221001', lat: 25.3108, lng: 83.0105, fee: 15, time: 20, min: 80,  radius: 6,  rating: 4.9, ratings: 4120, priceTier: 'BUDGET' },
      { name: 'Deena Chat Dashashwamedh',   desc: 'Varanasi institution serving signature hot milk gulab jamuns and kachori subzis.', cuisine: 'North Indian', addr: 'Luxa Road, Near Ramapura Crossing',          city: 'Varanasi',  state: 'Uttar Pradesh', pin: '221001', lat: 25.3120, lng: 83.0025, fee: 20, time: 25, min: 100, radius: 7,  rating: 4.7, ratings: 2310, priceTier: 'BUDGET' },
      { name: 'Shree Shivay Thali Heritage', desc: 'Premium, authentic multi-course pure vegetarian satvik Awadhi and North Indian thalis.', cuisine: ['Awadhi Mughlai','North Indian'], addr: 'Lahurabir Road, Opposite Azad Park',      city: 'Varanasi',  state: 'Uttar Pradesh', pin: '221002', lat: 25.3265, lng: 82.9985, fee: 35, time: 35, min: 250, radius: 8,  rating: 4.6, ratings: 890,  priceTier: 'PREMIUM' },
      { name: 'Roma’s Cafe Diner',         desc: 'Varanasi’s student-favorite hub for artisan pizzas, loaded sliders, and dynamic continental bakes.', cuisine: ['Continental','Cafe & Bakery'],  addr: 'Rathyatra Kamachha Road, Mahmoorganj', city: 'Varanasi',  state: 'Uttar Pradesh', pin: '221010', lat: 25.3211, lng: 82.9840, fee: 30, time: 30, min: 150, radius: 8,  rating: 4.4, ratings: 1540, priceTier: 'MID' },
      { name: 'Ming’s Garden',              desc: 'Authentic pan-Asian street food noodles, dumplings, and fiery garlic starters.', cuisine: 'Fast Food',    addr: 'Sankat Mochan Road, Lanka',                  city: 'Varanasi',  state: 'Uttar Pradesh', pin: '221005', lat: 25.2815, lng: 83.0010, fee: 25, time: 28, min: 120, radius: 6,  rating: 4.3, ratings: 920,  priceTier: 'BUDGET' },
      { name: 'The Hazelnut Factory Varanasi', desc: 'Premium modern luxury cafe serving artisanal bakery slices, cold brews, and premium milkshakes.', cuisine: 'Cafe & Bakery', addr: 'Nadesar Main Road, Cantt Area',              city: 'Varanasi',  state: 'Uttar Pradesh', pin: '221002', lat: 25.3420, lng: 82.9780, fee: 35, time: 22, min: 130, radius: 7,  rating: 4.7, ratings: 680,  priceTier: 'PREMIUM' },
      { name: 'Sunsutra',                  desc: 'Multi-cuisine premium fine dining specializing in rich, aromatic North Indian slow-cooked gravies.', cuisine: 'North Indian', addr: 'Sigra Road, Near Kuber Complex',             city: 'Varanasi',  state: 'Uttar Pradesh', pin: '221010', lat: 25.3240, lng: 82.9910, fee: 40, time: 35, min: 200, radius: 9,  rating: 4.5, ratings: 1105, priceTier: 'LUXURY' },

      // GURGAON
      { name: 'The CyberHub Bistro',        desc: 'Premium continental sizzlers, garlic-rubbed baguettes, and craft mocktails.', cuisine: ['Continental','Fast Food','Cafe & Bakery'],  addr: 'Ground Floor, DLF CyberHub',                 city: 'Gurgaon',   state: 'Haryana',       pin: '122002', lat: 28.4951, lng: 77.0878, fee: 45, time: 30, min: 300, radius: 10, rating: 4.5, ratings: 1840, priceTier: 'PREMIUM' },
      { name: 'Downtown Fast Food Club',    desc: 'Gourmet double-decker burgers, large peri peri seasoned wedges, and custom shakes.', cuisine: 'Fast Food',    addr: 'Sector 29 Market Area',                      city: 'Gurgaon',   state: 'Haryana',       pin: '122001', lat: 28.4682, lng: 77.0634, fee: 30, time: 25, min: 150, radius: 8,  rating: 4.4, ratings: 1320, priceTier: 'MID' },
      { name: 'Crust & Crumb Golf Course',  desc: 'Artisanal hand-tossed sourdough pepperoni pizzas and baked cheese dips.',      cuisine: 'Pizza',        addr: 'Golf Course Road, Sector 54',                city: 'Gurgaon',   state: 'Haryana',       pin: '122003', lat: 28.4415, lng: 77.1040, fee: 40, time: 35, min: 250, radius: 9,  rating: 4.2, ratings: 710,  priceTier: 'MID' },
      { name: 'The Blue Tokai Roasters',    desc: 'Single-origin cold brews steeped for 18 hours, lattes, and fresh cake slices.', cuisine: 'Cafe & Bakery', addr: 'Galleria Market, Sector 28',                city: 'Gurgaon',   state: 'Haryana',       pin: '122009', lat: 28.4665, lng: 77.0815, fee: 35, time: 20, min: 120, radius: 7,  rating: 4.7, ratings: 980,  priceTier: 'MID' },
      { name: 'Starbucks CyberHub',         desc: 'Global favorites: handcrafted dark espressos, cold brews, and breakfast croissants.', cuisine: 'Cafe & Bakery', addr: 'Building 10, DLF CyberHub',                   city: 'Gurgaon',   state: 'Haryana',       pin: '122002', lat: 28.4962, lng: 77.0890, fee: 35, time: 18, min: 100, radius: 8,  rating: 4.6, ratings: 2450, priceTier: 'PREMIUM' },
      { name: 'Punjab Grill Gurgaon',       desc: 'Gourmet North Indian heritage dining serving legendary butter chicken and tandoori kebabs.', cuisine: 'North Indian', addr: 'Ambience Mall, 3rd Floor',                     city: 'Gurgaon',   state: 'Haryana',       pin: '122002', lat: 28.5035, lng: 77.0972, fee: 50, time: 40, min: 350, radius: 10, rating: 4.6, ratings: 1520, priceTier: 'PREMIUM' },
      { name: 'Barbeque Nation Sector 29',  desc: 'Sizzling hot skewers grilled directly over your tabletop alongside a premium buffet.', cuisine: 'North Indian', addr: 'SCO 305, Sector 29',                         city: 'Gurgaon',   state: 'Haryana',       pin: '122001', lat: 28.4690, lng: 77.0645, fee: 40, time: 45, min: 400, radius: 9,  rating: 4.5, ratings: 3120, priceTier: 'PREMIUM' },
      { name: '21 Gun Salute',              desc: 'Royal princely state themed dining offering authentic slow-cooked Awadhi lamb and gravies.', cuisine: ['Awadhi Mughlai','North Indian','Continental'], addr: 'SCO 35-36, Sector 29 Market',                 city: 'Gurgaon',   state: 'Haryana',       pin: '122001', lat: 28.4675, lng: 77.0628, fee: 45, time: 38, min: 250, radius: 8,  rating: 4.4, ratings: 1140, priceTier: 'LUXURY' }
    ];

// Loop through each restaurant
    for (const r of restaurantData) {
      const assignedOwnerId = (r.city === 'Patna' || r.city === 'Delhi') ? ownerId : owner2Id;
      const restaurantId = crypto.randomUUID();
      
      // 🔥 SAFETY FIX: If cuisine is a string, wrap it in an array dynamically
      const cuisineArray = Array.isArray(r.cuisine) ? r.cuisine : [r.cuisine];
      
      // Convert array to a clean string so your existing DB varchar column handles it safely
      const cuisineStringForDb = cuisineArray.join(', ');

      // Insert Restaurant Structure
      await client.query(`
        INSERT INTO restaurants (
          id, owner_id, name, description, cuisine_type, delivery_fee, 
          avg_delivery_time, min_order_amount, delivery_radius_km, avg_rating, 
          total_ratings, address_line1, city, state, postal_code, latitude, longitude
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
      `, [
        restaurantId, assignedOwnerId, r.name, r.desc, cuisineStringForDb, r.fee,
        r.time, r.min, r.radius, r.rating, r.ratings, r.addr, r.city, r.state, r.pin, r.lat, r.lng
      ]);

      // ── NEW STRATEGY: Loop over every cuisine assigned to this specific restaurant ──
      for (const singleCuisine of cuisineArray) { // 👈 Use cuisineArray here instead of r.cuisine
        
        // Generates a dedicated Category row specific to this unique cuisine loop iteration
        const catRes = await client.query(
          `INSERT INTO categories (id, restaurant_id, name, slug) 
           VALUES ($1, $2, $3, $4) 
           RETURNING id`,
          [
            crypto.randomUUID(), 
            restaurantId, 
            singleCuisine, 
            `${restaurantId}-${singleCuisine.toLowerCase().replace(/[^a-z0-9]/g, '-')}` 
          ]
        );
        const categoryId = catRes.rows[0].id;

        // ── MATH MATRICES: APPLY PRICING MULTIPLIERS ────────────────────────────────
        const tierConfig = PRICE_TIERS[r.priceTier || 'MID'];
        const dishes = menuTemplates[singleCuisine] || [];

        for (const dish of dishes) {
          const rawScaledPrice = dish.basePrice * tierConfig.multiplier;
          const beautifulPrice = Math.round(rawScaledPrice / 10) * 10;
          const finalDishName = tierConfig.modifier(dish.name);

          await client.query(`
            INSERT INTO menu_items (id, restaurant_id, category_id, name, description, price, is_veg, is_available)
            VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
          `, [
            crypto.randomUUID(),
            restaurantId,
            categoryId,
            finalDishName,
            `Authentic, fresh house-crafted preparation of ${dish.name.toLowerCase()}.`,
            beautifulPrice,
            dish.isVeg
          ]);
        }
      } 
    }

    console.log(`  ✓ Successfully loaded ${restaurantData.length} multi-tier restaurants into relational maps.`);
    console.log('🏁 Database seeding execution sequence finished clean.');
  } catch (err) {
    console.error('❌ Critical anomaly detected during batch entry transactional sequence:', err);
  } finally {
    client.release();
    await pool.end();
  }
};

seed();