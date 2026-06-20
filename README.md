# FooDash 🍔

A full-stack, production-grade food delivery web application modeled after Swiggy/Zomato — built independently from scratch, covering customer ordering, restaurant management, driver dispatch, and platform administration in one cohesive system.

> Built on React 19 + Vite 8 on the frontend and Node.js + Express + PostgreSQL + Socket.io on the backend, with real-time order tracking, an algorithmic driver dispatch engine, Stripe payments, and a zero-dependency interactive demo tour.

---

## Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Architecture](#architecture)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Database Schema](#database-schema)
- [API Reference](#api-reference)
- [Driver Dispatch Engine](#driver-dispatch-engine)
- [Real-Time Events (Socket.io)](#real-time-events-socketio)
- [Demo Tour System](#demo-tour-system)
- [UI/UX & Design System](#uiux--design-system)
- [Known Issues Fixed](#known-issues-fixed--changelog)
- [Deployment](#deployment)
- [Roadmap](#roadmap)

---

## Overview

FooDash supports **four distinct user roles**, each with its own authenticated portal: **customer**, **restaurant owner**, **delivery agent**, and **admin**. The platform is seeded with **20+ restaurants across 9 Indian cities** with real GPS coordinates, and **22 delivery drivers** (one per city), making it functional as a realistic regional delivery network rather than a single-city demo.

Every layer was built from first principles: database schema, REST API, real-time event bus, a three-stage driver dispatch algorithm, and four frontend portals — no scaffolding or starter templates.

---

## Key Features

### Customer
- Location-aware restaurant discovery (Haversine-formula radius filtering)
- Cuisine filters and search
- Menu browsing with item customization (add-ons/variants via `price_modifier`)
- Cart with persistence across sessions (Zustand + localStorage)
- Checkout with Stripe card payments or Cash on Delivery
- Draggable map pin for precise delivery location (Leaflet + Nominatim reverse geocoding)
- Live order tracking with an animated, bearing-rotated driver marker on a real road route (Leaflet + OSRM)
- OTP-based delivery confirmation via email
- Order history with one-click **reorder**
- Loyalty points — earn on every order, redeem at checkout
- Group ordering (multiple contributors to one order)
- Scheduled pre-orders for a future time slot
- Mood-based restaurant recommendation engine
- Restaurant transparency pages (story, sourcing, kitchen photos)
- Allergen and nutrition info per item
- Competitor price comparison panel
- Interactive first-time demo tour walking through the full order flow

### Restaurant Owner
- Dashboard with revenue, order count, and average order value
- Live order feed (Kanban-style, real-time via Socket.io)
- Full menu management — categories, items, images, customization options
- Multi-restaurant support via `RestaurantContext` with a switcher dropdown
- Restaurant settings (hours, delivery radius, cuisine tags, cover image)

### Delivery Agent
- Online/offline availability toggle
- Active delivery view with route and OTP entry
- Delivery history
- Earnings breakdown (daily/weekly/monthly)

### Admin
- Platform-wide analytics (GMV, user growth, order volume)
- User management with role control
- Restaurant approval workflow
- Platform-wide order oversight

---

## Tech Stack

**Frontend**
| Technology | Purpose |
|---|---|
| React 19 | Core UI framework |
| Vite 8 | Build tool / dev server |
| Tailwind CSS | Styling, custom brand design system |
| Zustand | Client state (auth, cart, demo tour) |
| React Query (TanStack) | Server state, caching, invalidation |
| React Router v6 | Routing, nested layouts, role guards |
| Leaflet / React-Leaflet | Maps (location picker, live tracking) |
| Socket.io Client | Real-time updates |
| react-hot-toast | Toast notifications |

**Backend**
| Technology | Purpose |
|---|---|
| Node.js + Express | REST API server |
| PostgreSQL | Relational database |
| Socket.io | Real-time event bus (room-based) |
| JWT (jsonwebtoken) | Auth + refresh token rotation |
| express-validator | Request validation middleware |
| Multer + Cloudinary | Image upload (local fallback + CDN) |
| Stripe | Payment processing |
| OSRM | Real road routing for dispatch & simulation |

---

## Project Structure

```
foodash/
├── backend/
│   ├── config/
│   │   ├── db.js                   # PostgreSQL connection pool
│   │   ├── cloudinary.js           # Cloudinary configuration
│   │   ├── seed_additions.js       # Extra fields for seeded data
│   │   ├── migrate_additions.js    # Add fields to existing tables
│   │   ├── migrate_simulation.js   # Tables for simulation config
│   │   ├── migrate.js              # Run once to create all tables
│   │   └── seed.js                 # Demo data (restaurants, users, menu)
│   ├── controllers/
│   │   ├── auth.controller.js
│   │   ├── restaurant.controller.js
│   │   ├── menu.controller.js
│   │   ├── menu_extras.controller.js
│   │   ├── order.controller.js
│   │   ├── payment.controller.js
│   │   ├── delivery.controller.js
│   │   ├── simulation.controller.js
│   │   └── admin.controller.js
│   ├── services/
│   │   └── dispatch/                # 6 files — clustering, routing, assignment
│   ├── middleware/
│   │   ├── auth.middleware.js       # JWT verify + role guard
│   │   └── validation.middleware.js # express-validator rules
│   ├── routes/
│   │   ├── auth.routes.js / user.routes.js / restaurant.routes.js
│   │   ├── menu.routes.js / menu_extras.routes.js
│   │   ├── order.routes.js / payment.routes.js / delivery.routes.js
│   │   ├── simulation.routes.js / admin.routes.js / upload.routes.js
│   ├── socket/
│   │   └── index.js                 # Socket.io server + real-time events
│   ├── add-drivers.js               # Idempotent driver seed script
│   ├── .env.example
│   ├── package.json
│   └── server.js                    # Express app entry point
│
└── frontend/
    ├── src/
    │   ├── api/index.js             # Axios client + all API calls
    │   ├── store/
    │   │   ├── authStore.js         # Zustand auth state
    │   │   ├── cartStore.js         # Zustand cart (persisted)
    │   │   └── demoTourStore.js     # Zustand demo tour state
    │   ├── hooks/
    │   │   ├── useUserLocation.js   # Geolocation API wrapper
    │   │   └── useSocket.js         # Global socket.io hook
    │   ├── components/
    │   │   ├── common/               # Layouts, DemoTour, NotificationListener, etc.
    │   │   └── customer/              # CartDrawer, ItemCustomizationModal, etc.
    │   ├── pages/
    │   │   ├── Login.jsx / Register.jsx
    │   │   ├── customer/    # Home, RestaurantList/Detail, Checkout, OrderTracking, etc.
    │   │   ├── restaurant/  # Dashboard, Orders, MenuManagement, Settings, CreateRestaurant
    │   │   ├── driver/      # DriverDashboard, DriverDeliveries, DriverEarnings
    │   │   └── admin/       # Dashboard, Users, Restaurants, Orders
    │   ├── App.jsx           # Routes + role guards
    │   ├── main.jsx
    │   └── index.css         # Tailwind + custom component classes
    ├── .env.example
    ├── vite.config.js
    ├── tailwind.config.js
    └── package.json
```

---

## Architecture

FooDash follows a three-tier architecture (presentation → application → data) with a parallel real-time event layer.

```
┌─────────────────────────────────────────────────────────────────┐
│                        CLIENT TIER                                │
│  React 19 SPA (Vite 8)                                            │
│  [Customer Portal] [Restaurant Portal] [Driver Portal] [Admin]    │
│  Zustand (auth, cart, demoTour) + React Query (server state)      │
│  Socket.io Client  ◄──────────────────────────────────────────    │
└──────────────────────────┬──────────────────────────────────────┘
                            │ HTTP/REST + WebSocket
┌──────────────────────────▼──────────────────────────────────────┐
│                     APPLICATION TIER                              │
│  Node.js + Express                                                │
│  Middleware: JWT Auth │ Role Guard │ Validation                   │
│  Controllers: Auth, Restaurant, Menu, Order, Payment, Delivery     │
│  Dispatch Engine (6 service files)  │  Socket.io Server (rooms)    │
│  External Services: Stripe │ Cloudinary │ OSRM                    │
└──────────────────────────┬──────────────────────────────────────┘
                            │ pg connection pool
┌──────────────────────────▼──────────────────────────────────────┐
│                        DATA TIER                                  │
│  PostgreSQL                                                       │
│  users │ restaurants │ menu_categories │ menu_items                │
│  orders │ order_items │ order_status_history                       │
│  delivery_agents │ loyalty_transactions │ customisation_options    │
└─────────────────────────────────────────────────────────────────┘
```

### State Management (Frontend)

| Layer | Tool | Responsibility |
|---|---|---|
| Client state | Zustand | Auth session, cart contents, demo tour progress |
| Server state | React Query | Restaurant lists, orders, menu items — cached + invalidated |
| Persistence | localStorage | Cart, active restaurant selection, demo-tour completion flag |

### Routing Structure

```
/                      → CustomerLayout → Home
/restaurants           → CustomerLayout → RestaurantList
/restaurants/:id       → CustomerLayout → RestaurantDetail
/checkout              → CustomerLayout (customer only) → Checkout
/orders/:id            → CustomerLayout (customer only) → OrderTracking
/loyalty               → CustomerLayout (customer only) → LoyaltyPage
/restaurant/dashboard  → RestaurantLayout (restaurant_owner only)
/driver/dashboard      → DriverLayout (delivery_agent only)
/admin/dashboard       → AdminLayout (admin only)
```

### Request Lifecycle (Backend)

```
Incoming HTTP Request
  → Express Router
  → auth.middleware.js        (verifyToken → attaches req.user)
  → validation.middleware.js  (express-validator rules per route)
  → Controller function       (business logic + DB query)
  → PostgreSQL (via pg pool)
  → JSON Response
```

---

## Getting Started

### Prerequisites
- Node.js 18+
- PostgreSQL 14+
- npm

### Backend Setup

```bash
cd backend
npm install
cp .env.example .env        # fill in your DB, JWT, Stripe, Cloudinary, email config
node config/migrate.js      # create all tables
node config/seed.js         # seed restaurants, users, menus (20+ restaurants, 9 cities)
node add-drivers.js         # seed 22 drivers, one per city (idempotent — safe to re-run)
npm run dev                 # start the Express server (port 5000)
```

### Frontend Setup

```bash
cd frontend
npm install
cp .env.example .env        # set VITE_API_URL and VITE_STRIPE_PUBLIC_KEY
npm run dev                 # start the Vite dev server (port 5173)
```

### Windows / PowerShell Notes
This project was primarily developed on Windows. If you're on PowerShell:
- Use `.\start.bat` instead of `./start.sh` for any startup scripts
- Use `Remove-Item -Recurse -Force` instead of `rm -rf` for cleanup

---

## Environment Variables

**`backend/.env`**
```
PORT=5000
DB_HOST=
DB_PORT=
DB_NAME=
DB_USER=
DB_PASSWORD=

JWT_SECRET=
JWT_REFRESH_SECRET=
JWT_EXPIRES_IN=

CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=

EMAIL_HOST=
EMAIL_PORT=
EMAIL_USER=
EMAIL_PASS=

FRONTEND_URL=http://localhost:5173
```

**`frontend/.env`**
```
VITE_API_URL=http://localhost:5000/api
VITE_STRIPE_PUBLIC_KEY=pk_test_...
```

---

## Database Schema

| Table | Primary Key | Key Columns | Relationships |
|---|---|---|---|
| `users` | `user_id` | `email`, `role`, `has_completed_tour`, `loyalty_points` | — |
| `restaurants` | `restaurant_id` | `owner_id` (FK), `latitude`, `longitude`, `cuisine_type`, `is_active` | → users |
| `menu_categories` | `category_id` | `restaurant_id` (FK), `name`, `display_order` | → restaurants |
| `menu_items` | `item_id` | `category_id` (FK), `price`, `is_available`, `image_url` | → menu_categories |
| `customisation_options` | `option_id` | `item_id` (FK), `name`, `price_modifier` | → menu_items |
| `orders` | `order_id` | `customer_id`, `restaurant_id`, `agent_id` (FKs), `total_amount`, `status` | → users, restaurants, delivery_agents |
| `order_items` | `order_item_id` | `order_id` (FK), `item_id` (FK), `quantity`, `unit_price` | → orders, menu_items |
| `order_status_history` | `history_id` | `order_id` (FK), `status`, `changed_at`, `changed_by` | → orders, users |
| `delivery_agents` | `delivery_agent_id` | `user_id` (FK), `current_latitude`, `current_longitude`, `vehicle_type`, `is_available` | → users |
| `loyalty_transactions` | `transaction_id` | `user_id` (FK), `order_id` (FK), `points`, `type` (earn/redeem) | → users, orders |

**Order status pipeline:** `pending → confirmed → preparing → ready_for_pickup → picked_up → out_for_delivery → delivered` (or `cancelled` at any point before pickup).

---

## API Reference

All endpoints are prefixed with `/api`. Protected endpoints require `Authorization: Bearer <accessToken>`.

### Auth — `/api/auth`
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/auth/register` | Public | Register new user |
| POST | `/auth/login` | Public | Login, returns access + refresh tokens |
| POST | `/auth/logout` | Bearer | Invalidate refresh token |
| POST | `/auth/refresh` | Refresh token | Issue new access token |
| GET | `/auth/me` | Bearer | Get current user |
| POST | `/auth/verify-email` | Public | Verify email with token |

### Users — `/api/user`
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/user/profile` | Bearer | Get profile |
| PUT | `/user/profile` | Bearer | Update profile |
| PUT | `/user/password` | Bearer | Change password |
| POST | `/user/avatar` | Bearer | Upload avatar |

### Restaurants — `/api/restaurants`
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/restaurants` | Public | List with radius/cuisine/search filters |
| GET | `/restaurants/:id` | Public | Detail with full menu |
| POST | `/restaurants` | restaurant_owner | Create |
| PUT | `/restaurants/:id` | restaurant_owner | Update |
| DELETE | `/restaurants/:id` | restaurant_owner | Delete |
| GET | `/restaurants/:id/analytics` | restaurant_owner | Revenue, orders, avg order value |
| GET | `/restaurants/nearby` | Public | Haversine-filtered list |

### Menu — `/api/menu` & `/api/menu-extras`
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/menu/:restaurantId/categories` | Public | List categories |
| POST | `/menu/:restaurantId/categories` | restaurant_owner | Create (ownership-checked) |
| GET | `/menu/:restaurantId/items` | Public | List items |
| POST | `/menu/:restaurantId/items` | restaurant_owner | Create item |
| PUT | `/menu/items/:id` | restaurant_owner | Update item |
| DELETE | `/menu/items/:id` | restaurant_owner | Delete (ownership-checked) |
| GET | `/menu-extras/:itemId` | Public | Get customisation options |
| POST | `/menu-extras/:itemId` | restaurant_owner | Add option (`price_modifier`) |

### Orders — `/api/orders`
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/orders` | customer | Place order |
| GET | `/orders` | customer | Order history |
| GET | `/orders/:id` | customer/owner/agent | Detail + status history |
| PUT | `/orders/:id/status` | owner/agent | Advance status |
| POST | `/orders/:id/cancel` | customer | Cancel (pending/confirmed only) |
| POST | `/orders/:id/reorder` | customer | Clone past order into cart |
| POST | `/orders/:id/confirm-otp` | delivery_agent | Confirm delivery via OTP |

### Payments — `/api/payments`
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/payments/create-intent` | customer | Create Stripe PaymentIntent |
| POST | `/payments/webhook` | Stripe signature | Handle payment events |
| GET | `/payments/:orderId` | customer | Payment status |

### Delivery — `/api/delivery`
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| PUT | `/delivery/location` | delivery_agent | Update GPS (emits via socket) |
| PUT | `/delivery/availability` | delivery_agent | Toggle on/off duty |
| GET | `/delivery/active` | delivery_agent | Active assignment |
| GET | `/delivery/earnings` | delivery_agent | Earnings summary |

### Loyalty — `/api/loyalty`
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/loyalty/balance` | customer | Points balance |
| GET | `/loyalty/history` | customer | Earn/redeem history |
| POST | `/loyalty/redeem` | customer | Redeem at checkout |

### Admin — `/api/admin`
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/admin/users` | admin | List users |
| PUT | `/admin/restaurants/:id/approve` | admin | Approve listing |
| GET | `/admin/orders` | admin | Platform-wide orders |
| GET | `/admin/analytics` | admin | Revenue, GMV, growth |

### Simulation & Upload
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/simulation/start/:orderId` | restaurant_owner | Start delivery simulation |
| GET | `/simulation/status/:orderId` | customer | Get simulation state |
| POST | `/upload/image` | Bearer | Generic upload → Cloudinary/local |

---

## Driver Dispatch Engine

Located in `backend/services/dispatch/` across **6 service files**, implementing a three-stage pipeline:

```
Stage 1: Order Clustering
  → Groups nearby pending orders a single driver can handle together

Stage 2: Route Optimisation
  → Calls OSRM for real road routes: pickup → dropoff(s)
  → Vehicle-type speed table:
        motorcycle: 35 km/h urban average
        bicycle:    18 km/h urban average
        car:        28 km/h urban average

Stage 3: Driver Assignment
  → Batch ≤ 5 orders: exhaustive backtracking (minimum total distance)
  → Batch  > 5 orders: greedy nearest-neighbour fallback
  → Checks delivery_agents.is_available and current_latitude/current_longitude
```

---

## Real-Time Events (Socket.io)

Every order gets its own room: `order:${orderId}`. Customer, restaurant, and driver all join independently — there are no global broadcasts, so one customer's session can never see another's order events.

```js
socket.join(`order:${orderId}`)         // customer, restaurant, driver all join
io.to(`order:${orderId}`).emit(...)     // status update → that room only
io.to(`driver:${driverId}`).emit(...)   // dispatch assignment → driver room only
```

---

## Demo Tour System

A **zero-dependency, React 19-compatible** interactive walkthrough (`components/common/DemoTour.jsx`), built after `react-joyride` proved incompatible with React 19 + Vite 8's strict module resolution.

- **Spotlight overlay:** four positioned `<div>` strips frame the highlighted element; the center is real empty DOM, so clicks reach the actual page element with no JS workaround needed
- **Target tracking:** polls `getBoundingClientRect()` every 150ms to catch elements that mount asynchronously (e.g. restaurant cards after an API call)
- **Global step counter:** "Step 3 of 9" spans all tour groups, with a progress bar
- **Gate-based progression:** e.g. the `detail-add` group only advances once the user actually adds an item to the cart, verified via a Zustand store subscription
- **Route-aware:** automatically advances groups when the URL matches the next group's route test
- Triggerable manually via `window.startFooDashDemoOnDemand()`

Tour groups: `home` → `detail-add` → `detail-cart` → `checkout`, covering the full order-placing flow end to end.

---

## UI/UX & Design System

**Brand colour scale (orange)**

| Token | Hex | Usage |
|---|---|---|
| `brand-50` | `#fff7ed` | Hover backgrounds, ghost button fills |
| `brand-300` | `#fdba74` | Progress bars, secondary indicators |
| `brand-500` | `#f97316` | Primary buttons, links, active states |
| `brand-600` | `#ea580c` | Button hover state |
| `brand-800` | `#9a3412` | Dark text on light orange backgrounds |

**Typography:** Inter (system-ui fallback)

**Component classes** (Tailwind `@layer components`): `.btn-primary`, `.btn-secondary`, `.btn-ghost`, `.card`, `.input`, `.badge`, `.status-*` (8 order-status colors), `.skeleton` (shimmer loading state)

**Key interactive components:**
- `CartDrawer` — slide-in cart with live Zustand sync
- `ItemCustomizationModal` — dynamic option groups with `price_modifier` price accumulation
- `LocationPicker` — draggable Leaflet pin + Nominatim reverse geocoding
- Order tracking map — Leaflet + OSRM with bearing-rotated marker animation
- `PriceComparison` — cross-platform pricing panel
- `ReorderButton` — clones a past order into the cart in one click

Responsive throughout via Tailwind's `sm:`/`md:`/`lg:` prefixes; maps are height-constrained to avoid unbounded growth on mobile.

---

## Known Issues Fixed — Changelog

| Issue | Severity | Fix |
|---|---|---|
| **IDOR in menu controller** — `deleteMenuItem`/`createCategory` had no ownership checks; any restaurant owner could delete another restaurant's menu items | Critical | Added ownership verification (`owner_id` match) before every destructive/write operation |
| **ResizeObserver feedback loop** on the order tracking map froze the browser tab | Critical | Debounced resize handler; added dimension-comparison guard before calling Leaflet's `invalidateSize()` |
| **Loyalty points not debiting** — UI showed deduction but DB balance never changed | High | Added the actual `UPDATE users SET loyalty_points = ...` + transaction log insert that was missing from the redeem handler |
| **`price_modifier` field mismatch** — frontend read `priceModifier` (camelCase), backend returns `price_modifier` (snake_case); all customisation upcharges computed as ₹0 | Medium | Standardised frontend field access to match the DB column name |
| **`react-joyride` incompatible with React 19** — build failures and reconciler errors under Vite 8's strict resolution | Medium | Replaced entirely with a custom, zero-dependency `getBoundingClientRect()`-based spotlight tour engine |
| **Duplicate order validation false positives** — blocked legitimate repeat orders from the same restaurant in one session | Low | Tightened duplicate check to also compare `created_at` within a 60-second window |
| **Cuisine filter exact-match bug** — `WHERE cuisine_type = $1` returned zero results for case/partial mismatches | Low | Changed to `WHERE cuisine_type ILIKE $1` with wildcard binding |
| **Seed script `ON CONFLICT` syntax errors** | Low | Fixed conflict target columns; made driver seeding idempotent |
| **Missing migration columns for driver login** | Low | Added missing columns via `migrate_additions.js` |

---

## Deployment

### Recommended Production Path

| Component | Service | Notes |
|---|---|---|
| Frontend | Vercel / Netlify | Static `vite build`; env vars in dashboard |
| Backend API | Railway / Render / EC2 | `NODE_ENV=production`; PM2 for process management |
| PostgreSQL | Railway Postgres / AWS RDS | Managed service |
| WebSockets | Same server as API | Sticky sessions if behind a load balancer |
| Images | Cloudinary CDN | Remove local Multer fallback path in production |
| Routing (OSRM) | Self-hosted | The public OSRM demo server is rate-limited — **not** for production use |
| Payments | Stripe live mode | Swap test keys; verify webhook endpoint in Stripe dashboard |

> ⚠️ **Note:** the dispatch engine and delivery simulation currently call the OSRM **public demo server**, which has no SLA and is rate-limited. Self-host OSRM with an India OpenStreetMap extract (or switch to Google Maps Routes / Mapbox Directions API) before going to production.

### Live Application
`[ TO BE ADDED ]`

### GitHub Repository
`[ TO BE ADDED ]`

---

## Roadmap

**Short term**
- [ ] Add Vitest + Supertest test suite (dispatch engine, auth/ownership-critical endpoints)
- [ ] GitHub Actions CI/CD pipeline (lint → test → deploy)
- [ ] Self-host OSRM with an India extract
- [ ] Redis caching for `/restaurants/nearby`
- [ ] Sentry error tracking (frontend + backend)

**Medium term**
- [ ] React Native + Expo mobile app sharing the existing API
- [ ] UPI and wallet payments via Stripe Payment Element
- [ ] Restaurant analytics — order heatmaps, peak-time prediction
- [ ] Web Push notifications
- [ ] A/B testing harness for homepage ranking

**Long term**
- [ ] Decompose backend into microservices over a message queue
- [ ] Real-time GPS tracking via native mobile location ingestion
- [ ] ML-based mood-matcher recommendation engine (collaborative filtering)
- [ ] Multi-city surge pricing
- [ ] PCI-DSS compliance review ahead of live Stripe keys

---

## Author

**Manasvi Dev Kashyap**

Built independently, end-to-end — schema design, API, real-time engine, dispatch algorithm, four frontend portals, maps, payments, image pipeline, security audit, and deployment configuration.