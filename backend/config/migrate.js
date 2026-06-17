require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const { pool } = require('./db');

const migrate = async () => {
  const client = await pool.connect();
  try {
    console.log('Running migrations...');
    await client.query(`DROP TABLE IF EXISTS categories CASCADE;`);

    // PostGIS for location queries
    await client.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`);
    await client.query(`CREATE EXTENSION IF NOT EXISTS "postgis";`).catch(() => {
      console.warn('⚠️  PostGIS not available — falling back to Haversine distance calculation');
    });

    await client.query(`
      DO $$ BEGIN
        CREATE TYPE user_role AS ENUM ('customer','restaurant_owner','delivery_agent','admin');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN
        CREATE TYPE order_status AS ENUM (
          'pending','confirmed','preparing','ready_for_pickup',
          'picked_up','out_for_delivery','delivered','cancelled','refunded');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN
        CREATE TYPE payment_status AS ENUM ('pending','paid','failed','refunded');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN
        CREATE TYPE agent_status AS ENUM ('offline','online','busy');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        email                VARCHAR(255) UNIQUE NOT NULL,
        password_hash        VARCHAR(255) NOT NULL,
        full_name            VARCHAR(255) NOT NULL,
        phone                VARCHAR(20),
        role                 user_role NOT NULL DEFAULT 'customer',
        avatar_url           TEXT,
        is_active            BOOLEAN DEFAULT TRUE,
        email_verified       BOOLEAN DEFAULT FALSE,
        email_verify_token   TEXT,
        email_verify_expires  TIMESTAMPTZ,
        reset_token           TEXT,
        reset_token_expires   TIMESTAMPTZ,
        refresh_token         TEXT,
        push_subscription     JSONB,
        last_known_city       VARCHAR(100),
        last_known_lat        DECIMAL(10,8),
        last_known_lng        DECIMAL(11,8),
        created_at            TIMESTAMPTZ DEFAULT NOW(),
        updated_at            TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS addresses (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id       UUID REFERENCES users(id) ON DELETE CASCADE,
        label         VARCHAR(100),
        address_line1 VARCHAR(255) NOT NULL,
        address_line2 VARCHAR(255),
        city          VARCHAR(100) NOT NULL,
        state         VARCHAR(100) NOT NULL,
        postal_code   VARCHAR(20)  NOT NULL,
        country       VARCHAR(100) DEFAULT 'India',
        latitude      DECIMAL(10,8),
        longitude     DECIMAL(11,8),
        is_default    BOOLEAN DEFAULT FALSE,
        created_at    TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS restaurants (
        id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        owner_id           UUID REFERENCES users(id) ON DELETE CASCADE,
        name               VARCHAR(255) NOT NULL,
        description        TEXT,
        cuisine_type       VARCHAR(255),
        logo_url           TEXT,
        cover_url          TEXT,
        address_line1      VARCHAR(255) NOT NULL,
        city               VARCHAR(100) NOT NULL,
        state              VARCHAR(100) NOT NULL,
        postal_code        VARCHAR(20)  NOT NULL,
        latitude           DECIMAL(10,8),
        longitude          DECIMAL(11,8),
        phone              VARCHAR(20),
        email              VARCHAR(255),
        opening_time       TIME DEFAULT '09:00',
        closing_time       TIME DEFAULT '22:00',
        min_order_amount   DECIMAL(10,2) DEFAULT 0,
        delivery_fee       DECIMAL(10,2) DEFAULT 0,
        avg_delivery_time  INTEGER DEFAULT 30,
        delivery_radius_km DECIMAL(5,2) DEFAULT 10,
        avg_rating         DECIMAL(3,2)  DEFAULT 0,
        total_ratings      INTEGER DEFAULT 0,
        is_active          BOOLEAN DEFAULT TRUE,
        is_open            BOOLEAN DEFAULT TRUE,
        created_at         TIMESTAMPTZ DEFAULT NOW(),
        updated_at         TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
        name          VARCHAR(100) NOT NULL,
        slug          VARCHAR(255) UNIQUE NOT NULL,
        display_order INTEGER DEFAULT 0,
        created_at    TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS menu_items (
        id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
        category_id   UUID REFERENCES categories(id) ON DELETE SET NULL,
        name          VARCHAR(255) NOT NULL,
        description   TEXT,
        price         DECIMAL(10,2) NOT NULL,
        image_url     TEXT,
        is_veg        BOOLEAN DEFAULT FALSE,
        is_available  BOOLEAN DEFAULT TRUE,
        is_featured   BOOLEAN DEFAULT FALSE,
        spice_level   INTEGER CHECK (spice_level BETWEEN 0 AND 3) DEFAULT 0,
        prep_time     INTEGER DEFAULT 15,
        calories      INTEGER,
        tags          TEXT[],
        created_at    TIMESTAMPTZ DEFAULT NOW(),
        updated_at    TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id                        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        order_number              VARCHAR(20) UNIQUE NOT NULL,
        customer_id               UUID REFERENCES users(id),
        restaurant_id             UUID REFERENCES restaurants(id),
        delivery_agent_id         UUID REFERENCES users(id),
        status                    order_status DEFAULT 'pending',
        payment_status            payment_status DEFAULT 'pending',
        stripe_payment_intent_id  TEXT,
        delivery_address          JSONB NOT NULL,
        subtotal                  DECIMAL(10,2) NOT NULL,
        delivery_fee              DECIMAL(10,2) DEFAULT 0,
        taxes                     DECIMAL(10,2) DEFAULT 0,
        discount                  DECIMAL(10,2) DEFAULT 0,
        total                     DECIMAL(10,2) NOT NULL,
        special_instructions      TEXT,
        delivery_otp              VARCHAR(6), -- ➕ NEW TRACKING PIN COLUMN FIELD ADDED HERE
        estimated_delivery_time   TIMESTAMPTZ,
        delivered_at              TIMESTAMPTZ,
        cancelled_at              TIMESTAMPTZ,
        cancellation_reason       TEXT,
        created_at                TIMESTAMPTZ DEFAULT NOW(),
        updated_at                TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS order_items (
        id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        order_id       UUID REFERENCES orders(id) ON DELETE CASCADE,
        menu_item_id   UUID REFERENCES menu_items(id),
        name           VARCHAR(255) NOT NULL,
        price          DECIMAL(10,2) NOT NULL,
        quantity       INTEGER NOT NULL,
        customizations JSONB,
        subtotal       DECIMAL(10,2) NOT NULL,
        created_at     TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS order_status_history (
        id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        order_id   UUID REFERENCES orders(id) ON DELETE CASCADE,
        status     order_status NOT NULL,
        note       TEXT,
        changed_by UUID REFERENCES users(id),
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS delivery_agents (
        id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id           UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        vehicle_type      VARCHAR(50) DEFAULT 'bike',
        vehicle_number    VARCHAR(50),
        license_number    VARCHAR(100),
        status            agent_status DEFAULT 'offline',
        current_latitude  DECIMAL(10,8),
        current_longitude DECIMAL(11,8),
        total_deliveries  INTEGER DEFAULT 0,
        avg_rating        DECIMAL(3,2) DEFAULT 0,
        is_verified       BOOLEAN DEFAULT FALSE,
        created_at        TIMESTAMPTZ DEFAULT NOW(),
        updated_at        TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS reviews (
        id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        order_id          UUID REFERENCES orders(id),
        customer_id       UUID REFERENCES users(id),
        restaurant_id     UUID REFERENCES restaurants(id),
        delivery_agent_id UUID REFERENCES users(id),
        restaurant_rating INTEGER CHECK (restaurant_rating BETWEEN 1 AND 5),
        delivery_rating   INTEGER CHECK (delivery_rating BETWEEN 1 AND 5),
        food_rating       INTEGER CHECK (food_rating BETWEEN 1 AND 5),
        comment           TEXT,
        images            TEXT[],
        created_at        TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS coupons (
        id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        code             VARCHAR(50) UNIQUE NOT NULL,
        description      TEXT,
        discount_type    VARCHAR(20) DEFAULT 'percentage',
        discount_value   DECIMAL(10,2) NOT NULL,
        min_order_amount DECIMAL(10,2) DEFAULT 0,
        max_discount     DECIMAL(10,2),
        usage_limit      INTEGER,
        used_count       INTEGER DEFAULT 0,
        expires_at       TIMESTAMPTZ,
        is_active        BOOLEAN DEFAULT TRUE,
        created_at       TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id    UUID REFERENCES users(id) ON DELETE CASCADE,
        title      VARCHAR(255) NOT NULL,
        body       TEXT NOT NULL,
        type       VARCHAR(50),
        data       JSONB,
        is_read    BOOLEAN DEFAULT FALSE,
        push_sent  BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS driver_earnings (
        id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        agent_id   UUID REFERENCES users(id) ON DELETE CASCADE,
        order_id   UUID REFERENCES orders(id) ON DELETE SET NULL,
        amount     DECIMAL(10,2) NOT NULL,
        type       VARCHAR(30) DEFAULT 'delivery',
        status     VARCHAR(20) DEFAULT 'pending',
        paid_at    TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS withdrawal_requests (
        id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        agent_id     UUID REFERENCES users(id) ON DELETE CASCADE,
        amount       DECIMAL(10,2) NOT NULL,
        upi_id       VARCHAR(255),
        bank_account VARCHAR(255),
        status       VARCHAR(20) DEFAULT 'pending',
        processed_at TIMESTAMPTZ,
        created_at   TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Indexes
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_restaurants_active    ON restaurants(is_active, is_open);
      CREATE INDEX IF NOT EXISTS idx_restaurants_city      ON restaurants(city);
      CREATE INDEX IF NOT EXISTS idx_restaurants_state     ON restaurants(state);
      CREATE INDEX IF NOT EXISTS idx_restaurants_location  ON restaurants(latitude, longitude)
        WHERE latitude IS NOT NULL AND longitude IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_menu_items_restaurant ON menu_items(restaurant_id);
      CREATE INDEX IF NOT EXISTS idx_orders_customer       ON orders(customer_id);
      CREATE INDEX IF NOT EXISTS idx_orders_restaurant     ON orders(restaurant_id);
      CREATE INDEX IF NOT EXISTS idx_orders_status         ON orders(status);
      CREATE INDEX IF NOT EXISTS idx_notifications_user    ON notifications(user_id, is_read);
      CREATE INDEX IF NOT EXISTS idx_driver_earnings_agent ON driver_earnings(agent_id);
    `);

    // Auto-update updated_at trigger
    await client.query(`
      CREATE OR REPLACE FUNCTION update_updated_at()
      RETURNS TRIGGER AS $$
      BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
      $$ LANGUAGE plpgsql;

      DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
      CREATE TRIGGER trg_users_updated_at
        BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at();

      DROP TRIGGER IF EXISTS trg_restaurants_updated_at ON restaurants;
      CREATE TRIGGER trg_restaurants_updated_at
        BEFORE UPDATE ON restaurants FOR EACH ROW EXECUTE FUNCTION update_updated_at();

      DROP TRIGGER IF EXISTS trg_orders_updated_at ON orders;
      CREATE TRIGGER trg_orders_updated_at
        BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION update_updated_at();
    `);

    // ── USER LOCATION PATCHES ──────────────────────────────────────────────────
    await client.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS last_known_city VARCHAR(100);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS last_known_lat DECIMAL(10,8);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS last_known_lng DECIMAL(11,8);
    `);

    await client.query(`
      ALTER TABLE restaurants ADD COLUMN IF NOT EXISTS delivery_radius_km DECIMAL(5,2) DEFAULT 10;
    `);

    console.log('✅ Migration completed!');
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
};

migrate();