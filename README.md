# GABVAULT — Inventory & Sales Management System

**GABVAULT** is a full-stack Inventory and Sales Management System built for the TECH4YOUTH Capstone Project (Project 6). It helps businesses manage product catalogs, categories, stock levels, low-stock alerts, point-of-sale transactions, atomic stock deductions, audit logs, and date-filtered sales performance.

---

## Tech Stack

- **Frontend:** React.js (Vite), React Router (`react-router-dom`), HTML5, CSS3, Fetch API
- **Backend:** Node.js, Express.js (v5), JWT (`jsonwebtoken`), `bcrypt`, `cors`, `dotenv`
- **Database:** MySQL 8.0 with `mysql2` parameterized SQL queries (no ORM)

---

## Key Features

- **Authentication & Role-Based Authorization:** Register and sign in with `bcrypt`-hashed passwords and JWT tokens. Supports `admin`, `manager`, and `staff` roles with protected frontend routes and backend endpoints.
- **Product & Category Management:** Full CRUD for categories and products, SKU tracking, cost/retail prices, and low-stock thresholds.
- **Point of Sale (POS) & Atomic Stock Updates:** Record multi-item sales transactions inside a MySQL transaction (`BEGIN / COMMIT / ROLLBACK`), automatically deducting product stock and logging `SALE` entries in `stock_movements`.
- **Low-Stock Indicators & Stock Movements:** Highlights low-stock and out-of-stock products, allows managers/admins to record `RESTOCK`, `ADJUSTMENT`, and `RETURN` movements, and keeps a full audit ledger.
- **Sales Summaries & Analytics Dashboard:** Date-range presets (`Today`, `7 Days`, `30 Days`, `All Time`, custom range), revenue totals, averages, top-selling products, daily sales bars, and printable receipts.
- **Search, Filtering & Responsive UI:** Instant search and filtering across products, categories, sales, and stock movements on mobile, tablet, and desktop screens.

---

## Database Schema (MySQL)

Defined in `backend/sql/schema.sql`:

1. **`users`** — User accounts, `bcrypt` password hashes, and roles (`admin`, `manager`, `staff`).
2. **`categories`** — Product categories (`1-to-many` with `products`).
3. **`products`** — SKU, name, description, `unit_price`, `cost_price`, `stock_quantity`, `low_stock_threshold`, `unit`, and `category_id` FK.
4. **`sales_transactions`** — Receipt header (`receipt_number`, `customer_name`, `payment_method`, `total_amount`, `total_items`, `sold_by` FK, `sale_date`).
5. **`sales_items`** — Line items (`many-to-many` bridge between `sales_transactions` and `products`).
6. **`stock_movements`** — Audit trail of `RESTOCK`, `SALE`, `ADJUSTMENT`, and `RETURN` changes.

---

## Local Setup

### 1. Configure Environment Variables
Edit `backend/.env` (created from `backend/.env.example`) with your MySQL credentials:

```env
PORT=5000
NODE_ENV=development
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=gabvault
JWT_SECRET=your_long_random_secret
JWT_EXPIRES_IN=7d
CORS_ORIGIN=http://localhost:5173
```

### 2. Initialize MySQL Database & Seed Demo Data
Ensure MySQL Server 8.0 is running, then from `backend/`:

```bash
cd backend
npm run db:setup
npm run db:seed
```

Seeded demo accounts (password: `GabVault123!`):
- **Admin:** `admin@gabvault.com`
- **Manager:** `manager@gabvault.com`
- **Staff:** `staff@gabvault.com`

### 3. Start Backend & Frontend
In two terminals:

```bash
# Terminal 1 — Backend API (http://localhost:5000)
cd backend
npm run dev

# Terminal 2 — React Frontend (http://localhost:5173)
cd frontend
npm run dev
```

---

## REST API Endpoints

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | API and MySQL healthcheck |
| `POST` | `/api/auth/register` | Public | Register a new account |
| `POST` | `/api/auth/login` | Public | Sign in and receive JWT |
| `GET` | `/api/auth/me` | Authenticated | Get current user profile |
| `GET` | `/api/dashboard` | Authenticated | Performance KPIs, trends, low-stock alerts |
| `GET` | `/api/categories` | Authenticated | List categories with product & stock counts |
| `POST` / `PUT` / `DELETE` | `/api/categories` | Admin, Manager | Create, update, delete category |
| `GET` | `/api/products` | Authenticated | Search, filter, sort, and paginate products |
| `GET` | `/api/products/:id` | Authenticated | Product details + recent stock movements |
| `POST` / `PUT` / `PATCH` / `DELETE` | `/api/products` | Admin, Manager | Create, update, archive/delete product |
| `GET` | `/api/stock/movements` | Authenticated | Filterable stock movement audit log |
| `POST` | `/api/stock/adjust` | Admin, Manager | Record restock, return, or stock adjustment |
| `GET` | `/api/sales` | Authenticated | Sales history + date-filtered summary totals |
| `GET` | `/api/sales/:id` | Authenticated | Single sale receipt with line items |
| `POST` | `/api/sales` | Authenticated | Record sale and atomically deduct stock |
| `GET` / `PATCH` | `/api/users` | Admin | Manage team roles and active status |

A ready-to-import Postman collection is included at `backend/GABVAULT.postman_collection.json`.

---

## Deploying on Vercel

This repository is pre-configured to deploy both `backend` and `frontend` on Vercel as two separate Vercel projects from the same GitHub repository (using a managed cloud MySQL database such as Aiven, Railway, TiDB Cloud, or AWS RDS).

### Step 1: Provision & Seed Cloud MySQL
Create a managed MySQL 8.0 database, then point `backend/.env` temporarily at the cloud database and run:

```bash
cd backend
npm run db:setup
npm run db:seed
```

### Step 2: Deploy the Backend (`backend/` as Vercel Project)
1. Import the GitHub repository in Vercel and set **Root Directory** to `backend`.
2. Leave Framework Preset as **Other** (uses [backend/vercel.json](backend/vercel.json) and [backend/api/index.js](backend/api/index.js)).
3. Add Environment Variables:
   - `NODE_ENV=production`
   - `DB_HOST=<your-mysql-host>`
   - `DB_PORT=<your-mysql-port>`
   - `DB_USER=<your-mysql-user>`
   - `DB_PASSWORD=<your-mysql-password>`
   - `DB_NAME=gabvault`
   - `DB_SSL=true` *(set to `false` only if your MySQL provider does not use TLS)*
   - `DB_SSL_REJECT_UNAUTHORIZED=true` *(set to `false` for self-signed cloud certs)*
   - `JWT_SECRET=<long-random-secret>`
   - `JWT_EXPIRES_IN=7d`
   - `CORS_ORIGIN=https://your-frontend.vercel.app` *(comma-separated; supports wildcards like `https://*.vercel.app`)*
4. Deploy and verify `https://<your-backend>.vercel.app/api/health` returns `"database": "connected"`.

### Step 3: Deploy the Frontend (`frontend/` as Vercel Project)
1. Import the same GitHub repository in Vercel as a second project and set **Root Directory** to `frontend`.
2. Framework Preset: **Vite** (`npm run build`, output directory `dist`). [frontend/vercel.json](frontend/vercel.json) handles React Router SPA rewrites.
3. Add Environment Variable:
   - `VITE_API_URL=https://<your-backend>.vercel.app/api`
4. Deploy, then update `CORS_ORIGIN` on the backend project if needed to match your exact frontend Vercel URL.
