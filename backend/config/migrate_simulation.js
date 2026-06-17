// backend/config/migrate_simulation.js
// Run after migrate.js and migrate_additions.js
// Adds: delivery_otps table, simulation columns on orders

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const { pool } = require('./db');

const migrate = async () => {
  const client = await pool.connect();
  try {
    console.log('Running simulation migration...');

    // CRITICAL FIX: Ensure UUID extension exists before creating the table
    await client.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`);

    // ── OTP table ─────────────────────────────────────────────────────────────
    // One OTP per order. Generated when status → out_for_delivery.
    // otp_hash: bcrypt hash of the 6-digit code (never store plain)
    // used_at: set when driver submits correct OTP → triggers 'delivered'
    await client.query(`
      CREATE TABLE IF NOT EXISTS delivery_otps (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        order_id    UUID UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
        otp_hash    TEXT NOT NULL,
        expires_at  TIMESTAMPTZ NOT NULL,
        used_at     TIMESTAMPTZ,
        attempts    INTEGER DEFAULT 0,
        created_at  TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_delivery_otps_order
        ON delivery_otps(order_id);
    `);

    // ── Simulation columns on orders ──────────────────────────────────────────
    // route_geometry: GeoJSON LineString from OSRM (restaurant → customer)
    // sim_started_at: when customer clicked "Run Simulation"
    // driver_sim_lat/lng: last broadcast simulated position (for page refresh)
    // NOTE: Using DOUBLE PRECISION for lat/lng prevents unnecessary numeric rounding
    await client.query(`
      ALTER TABLE orders
        ADD COLUMN IF NOT EXISTS route_geometry   JSONB,
        ADD COLUMN IF NOT EXISTS route_duration_s INTEGER,
        ADD COLUMN IF NOT EXISTS sim_started_at   TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS driver_sim_lat   DOUBLE PRECISION,
        ADD COLUMN IF NOT EXISTS driver_sim_lng   DOUBLE PRECISION;
    `);

    // ── Simulation columns on delivery_agents ─────────────────────────────────
    // sim_lat/lng: current simulated position broadcast via socket
    await client.query(`
      ALTER TABLE delivery_agents
        ADD COLUMN IF NOT EXISTS sim_lat DOUBLE PRECISION,
        ADD COLUMN IF NOT EXISTS sim_lng DOUBLE PRECISION;
    `);

    console.log('✅ Simulation migration complete!');
    console.log('   • uuid-ossp extension verified');
    console.log('   • delivery_otps table created');
    console.log('   • orders simulation columns updated (DOUBLE PRECISION)');
    console.log('   • delivery_agents simulation columns updated');

  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    throw err;
  } finally {
    client.release();
    // Only shut down the pool if this script runs entirely standalone
    await pool.end(); 
  }
};

migrate();