# CarRental Management System

Phase 1 project foundation: React + Vite frontend and Express backend prepared for Oracle Database 21c XE through `node-oracledb`. No database tables are created in this phase.

## Requirements

- Node.js 20.19+ or 22.12+
- Oracle Database 21c XE for database-backed work (the health endpoint does not require Oracle to be running)

## Install dependencies

From the project root, install each app's dependencies:

```sh
cd frontend
npm install
npm install bootstrap
cd ../backend
npm install
```

## Configure Oracle

Copy `.env.example` to `backend/.env` and set the Oracle username, password, and connect string for your local Oracle XE installation. Never commit `backend/.env`. A common XE service name is `XEPDB1`; verify the service name used by your installation. The connection pool is created when `initializePool()` is called by backend code.

## Run the apps

In one terminal:

```sh
cd frontend
npm run dev
```

In another terminal:

```sh
cd backend
npm run dev
```

Vite runs at `http://localhost:5173`; Express runs at `http://localhost:3000`. Check `http://localhost:3000/api/health` for `{ "status": "ok", "service": "car-rental-api" }`. The API can start without Oracle because the pool is initialized on demand.

## Main folders

- `frontend/` — React application and Vite configuration
- `backend/src/config/database.js` — Oracle pool and connection helpers
- `backend/src/app.js` — Express middleware and health endpoint
- `backend/src/server.js` — starts the HTTP server
- `database/` — reserved for Oracle scripts in a later phase
