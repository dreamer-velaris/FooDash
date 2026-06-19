# FooDash — Full-Stack Food Delivery Platform

## Tech Stack
- **Frontend**: React 18, Vite, Tailwind CSS, Zustand, React Query, Socket.io-client, Stripe.js
- **Backend**: Node.js, Express, Socket.io, Stripe, JWT
- **Database**: PostgreSQL
- **Cache/Sessions**: Redis (optional but recommended)

---

## Project Structure

```
foodash/
├── backend/
│   ├── config/
│   │   ├── db.js   
|   |   |--cloudinary.js      # Cloudinary configuration
|   |   |--seed_additions.js  # Add extra fields to seeded data
|   |   |--migrate_additions.js # Add extra fields to existing tables
|   |   |--migrate_simulation.js # Create tables matching simulation config
│   │   ├── migrate.js        # Run once to create all tables
│   │   └── seed.js           # Demo data (restaurants, users, menu)
│   ├── controllers/
│   │   ├── auth.controller.js
│   │   ├── restaurant.controller.js
│   │   ├── menu.controller.js
|   |   |-- menu_extras.controller.js  # New controller for menu item extras
│   │   ├── order.controller.js
│   │   ├── payment.controller.js
│   │   ├── delivery.controller.js
|   |   |--simulation.controller.js       # New controller for simulation-specific endpoints
│   │   └── admin.controller.js
│   ├── middleware/
│   │   ├── auth.middleware.js       # JWT verify + role guard
│   │   └── validation.middleware.js # express-validator rules
│   ├── routes/
│   │   ├── auth.routes.js
│   │   ├── user.routes.js
│   │   ├── restaurant.routes.js
│   │   ├── menu.routes.js
|   |   |-- menu_extras.routes.js          # Routes for menu item extras
│   │   ├── order.routes.js
|   |   |--simulation.routes.js                   # Routes for simulation-specific endpoints
│   │   ├── payment.routes.js
│   │   ├── delivery.routes.js
│   │   ├── admin.routes.js
│   │   └── upload.routes.js
│   ├── socket/
│   │   └── index.js          # Socket.io server + real-time events
│   ├── .env.example
|   |-- .env                      # Create this with your config (see .env.example)
│   ├── package.json
│   └── server.js             # Express app entry point
│
└── frontend/
    ├── src/
    │   ├── api/index.js       # Axios client + all API calls
    │   ├── store/
    │   │   ├── authStore.js   # Zustand auth state
    |   |   |--demoTourStore.js  # Zustand demo tour state
    │   │   └── cartStore.js   # Zustand cart (persisted)
    │   ├── hooks/
    |   |   ├── useUserLocation.js  # Get user location with Geolocation API
    │   │   └── useSocket.js   # Global socket.io hook
    │   ├── components/
    │   │   ├── common/        # DemoTour,AdminLayout.jsx, AvatarUpload.jsx,CustomerLayout.jsx,DriverLayout.jsx,ImageLayout.jsx,RestaurantLayout.jsx,LoadingScreen.jsx, LocationPicker.jsx,StripePaymentForm.jsx,NotificationListener.jsx, DemoTour.jsx
    │   │   └── customer/      # CartDrawer.jsx,PaymentSuccess.jsx, ItemCustomizationModal.jsx, ReorderButton.jsx, PriceComparison.jsx
    │   ├── pages/
    │   │   ├── Login.jsx / Register.jsx
    │   │   ├── customer/      # Home, RestaurantList, RestaurantDetail, Checkout, OrderTracking, OrderHistory, Profile, PaymentSuccess.jsx, LoyaltyPage.jsx
    │   │   ├── restaurant/    # Dashboard, Orders, MenuManagement, Settings,CreateRestaurant.jsx,MenuItemOptions.jsx
    │   │   ├── driver/        # DriverDashboard, DriverDeliveries, DriverEarnings
    │   │   └── admin/         # Dashboard, Users, Restaurants, Orders
    │   ├── App.jsx            # Routes + role guards
    │   ├── main.jsx
    │   └── index.css          # Tailwind + custom classes
    ├── .env.example
    ├── vite.config.js
    ├── tailwind.config.js
    └── package.json
```

---

## Prerequisites

Install these before starting:

| Tool | Version | Download |
|------|---------|----------|
| Node.js | 18+ | https://nodejs.org |
| PostgreSQL | 14+ | https://postgresql.org/download |
| Redis | 7+ (optional) | https://redis.io/download |
| Git | any | https://git-scm.com |

---

## Step-by-Step Setup

### Step 1 — PostgreSQL Setup

```bash
# Start PostgreSQL, then open psql
psql -U postgres

# Create the database
CREATE DATABASE foodash;

# Exit psql
\q
```

### Step 2 — Backend Setup

```bash
cd foodash/backend

# Install dependencies
npm install

# Copy and fill in environment variables
cp .env.example .env
```

Edit `.env` with your values:

```env
PORT=5000
NODE_ENV=development

DB_HOST=localhost
DB_PORT=5432
DB_NAME=foodash
DB_USER=postgres
DB_PASSWORD=your_postgres_password

JWT_SECRET=change_this_to_a_long_random_string
JWT_REFRESH_SECRET=another_long_random_string

STRIPE_SECRET_KEY=sk_test_xxxxx          # from stripe.com/dashboard
STRIPE_WEBHOOK_SECRET=whsec_xxxxx        # from Stripe CLI (step 5)

FRONTEND_URL=http://localhost:5173
```

```bash
# Run database migrations (creates all tables)
node config/migrate.js

# Seed demo data (restaurants, users, menu items)
node config/seed.js

# Start backend in dev mode
npm run dev
# → Server running on http://localhost:5000
```

### Step 3 — Frontend Setup

```bash
cd foodash/frontend

# Install dependencies
npm install

# Copy env file
cp .env.example .env
```

Edit `frontend/.env`:

```env
VITE_STRIPE_PUBLISHABLE_KEY=pk_test_xxxxx   # from stripe.com/dashboard
```

```bash
# Start frontend dev server
npm run dev
# → App running on http://localhost:5173
```

### Step 4 — Stripe Setup (for payments)

1. Create a free account at **https://stripe.com**
2. In Dashboard → Developers → API Keys: copy your **test** keys
3. Put `sk_test_...` in backend `.env` as `STRIPE_SECRET_KEY`
4. Put `pk_test_...` in frontend `.env` as `VITE_STRIPE_PUBLISHABLE_KEY`

**For Stripe webhooks in development:**

```bash
# Install Stripe CLI: https://stripe.com/docs/stripe-cli
brew install stripe/stripe-cli/stripe     # macOS
# or download from https://github.com/stripe/stripe-cli/releases

# Login
stripe login

# Forward webhooks to local server
stripe listen --forward-to localhost:5000/api/payments/webhook

# Copy the webhook signing secret it prints → paste into .env as STRIPE_WEBHOOK_SECRET
```

**Test card numbers:**
- ✅ Success: `4242 4242 4242 4242` | Any future date | Any 3-digit CVC
- ❌ Decline: `4000 0000 0000 0002`

### Step 5 — Access the App

Open **http://localhost:5173** and use these demo accounts:

| Role | Email | Password |
|------|-------|----------|
| Customer | customer@foodash.com | password123 |
| Restaurant | restaurant@foodash.com | password123 |
| Driver | driver@foodash.com | password123 |
| Admin | admin@foodash.com | password123 |

---

## User Flows

### Customer
1. Browse restaurants → open a restaurant → add items to cart
2. Go to checkout → enter address → pay with card
3. Track order in real time at `/orders/:id`

### Restaurant Owner
1. Login → `/restaurant/dashboard` — see incoming orders
2. `/restaurant/orders` — confirm → prepare → mark ready
3. `/restaurant/menu` — add/edit/toggle menu items
4. `/restaurant/settings` — update hours, delivery fee, toggle open/closed

### Delivery Agent
1. Login → `/driver/dashboard` → go **Online**
2. Available orders appear — click **Accept**
3. `/driver/deliveries` — update status: Pickup → Delivering → Delivered

### Admin
1. `/admin/dashboard` — revenue charts, live stats
2. `/admin/users` — ban/unban users
3. `/admin/restaurants` — activate/deactivate restaurants
4. `/admin/orders` — view all platform orders

---

## API Endpoints Summary

```
Auth       POST   /api/auth/register|login|refresh|logout
           GET    /api/auth/me

Users      GET    /api/users/profile
           PUT    /api/users/profile|password
           POST   /api/users/addresses
           GET    /api/users/notifications

Restaurants GET   /api/restaurants?search=&city=&cuisine=&sort=
            GET   /api/restaurants/:id
            POST  /api/restaurants
            PUT   /api/restaurants/:id
            GET   /api/restaurants/owner/me
            GET   /api/restaurants/:id/orders

Menu       GET    /api/menu/:restaurantId/items
           POST   /api/menu/:restaurantId/items
           PUT    /api/menu/items/:id
           DELETE /api/menu/items/:id

Orders     POST   /api/orders
           GET    /api/orders/my
           GET    /api/orders/:id
           PATCH  /api/orders/:id/status

Payments   POST   /api/payments/create-intent
           POST   /api/payments/webhook
           POST   /api/payments/refund

Delivery   GET    /api/delivery/available-orders
           POST   /api/delivery/orders/:id/accept
           PATCH  /api/delivery/location|status
           GET    /api/delivery/stats

Admin      GET    /api/admin/dashboard|users|restaurants|orders
           PATCH  /api/admin/users/:id|restaurants/:id
           POST   /api/admin/coupons
```

## Socket.io Events

| Event | Direction | Description |
|-------|-----------|-------------|
| `track_order` | Client → Server | Subscribe to order updates |
| `order_status_update` | Server → Client | Order status changed |
| `agent_location_update` | Server → Client | Driver GPS update |
| `new_paid_order` | Server → Restaurant | New order received |
| `new_delivery` | Server → Agent | New delivery assignment |
| `notification` | Server → Client | Push notification |

---

## Production Deployment Notes

- Set `NODE_ENV=production` in backend `.env`
- Use a managed PostgreSQL service (Railway, Neon, RDS, Supabase)
- Use Redis Cloud or Upstash for sessions
- Deploy backend to Railway / Render / Fly.io
- Deploy frontend to Vercel / Netlify — set `VITE_STRIPE_PUBLISHABLE_KEY`
- Update `FRONTEND_URL` in backend `.env` to production domain
- Set up real Stripe webhook endpoint in Stripe Dashboard (not CLI)
