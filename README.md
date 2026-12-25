# RENTALO Car Rental Management

React/Vite frontend and Node.js/Express API backed by Neon PostgreSQL.

## Requirements

- Node.js 20.19+ or 22.12+
- Neon PostgreSQL database with the eight application tables already created

## Local setup

Install each app's dependencies with `npm ci` in `frontend/` and `backend/`. Copy `backend/.env.example` to `backend/.env`, then set `DATABASE_URL` to the Neon connection string from the Neon dashboard. Keep the connection string private. Neon TLS is enabled by the backend pool configuration.

Run `npm run dev` in `frontend/` and `backend/`. The frontend uses `http://localhost:3000` unless `VITE_API_URL` is set. Check `http://localhost:3000/api/health` for the service health response. Health does not need a database connection; database-backed endpoints require a valid `DATABASE_URL`.

The API expects the existing tables `categories`, `clients`, `vehicles`, `rentals`, `contracts`, `payments`, `audit_log`, and `agency_settings`. No sample data is required. The agency settings route expects the singleton row with `settings_id = 1` to exist.

## Deploy the backend to Render

1. Create a Render **Web Service** from `wissal202/CarRental-Management` and select branch `postgres-migration`.
2. Set **Root Directory** to `backend`.
3. Set **Build Command** to `npm ci` and **Start Command** to `npm start`.
4. Add `DATABASE_URL` using the Neon connection string (use the pooled connection string for Render), `FRONTEND_ORIGIN` using the deployed frontend's exact origin, and optionally `PGPOOL_MAX` (default `5`). Render supplies `PORT` automatically.
5. Deploy from Render when you are ready, then check `https://<your-render-service>/api/health`.
6. Configure the frontend's `VITE_API_URL` to the Render service origin when deploying the frontend separately.

Do not commit `.env` files or put credentials in the repository. This guide does not deploy any service.

## Folders

- `backend/` — Express API and PostgreSQL access
- `frontend/` — React/Vite application
- `database/` — historical Oracle scripts; the running backend no longer uses them
