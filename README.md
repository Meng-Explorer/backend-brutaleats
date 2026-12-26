# BrutalEats

Node.js API and Vue client.

## Local development

1. Install dependencies with `npm ci`.
2. Copy `.env.example` to `.env`.
3. Set `JWT_SECRET` to a random value. Generate one with `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`.
4. Start the local MongoDB service with `docker compose up -d`.
5. Start the API with `npm run dev` and the client with `npm run dev:client`.
6. Open `http://localhost:5173` or check `http://localhost:3000/api/health/ready`.

The local Compose database binds to loopback. Compose reads `MONGO_ROOT_USERNAME` and `MONGO_ROOT_PASSWORD` from `.env`; keep `.env` private. If the Mongo volume already exists, Mongo keeps the credentials created on its first initialization.

`npm run seed` **deletes and replaces** the restaurants, menu items, drivers, orders, and reviews in the `brutaleats` database. Use it only with local development data. `npm run seed:users` adds local test accounts and also requires `SEED_PASSWORD`.

## Production deployment

Build the API image with `docker build -t brutaleats-api .`. Run it on a platform that injects environment variables and puts the service behind an HTTPS reverse proxy. The image runs as the unprivileged Node user and includes a readiness health check.

Set these values in the deployment platform's secret/configuration store:

- `NODE_ENV=production`
- `PORT=3000` (or the port supplied by the platform)
- `MONGODB_URI` for a managed MongoDB database, using a dedicated application user with access only to `brutaleats`
- `JWT_SECRET` with at least 32 random characters; use a separate value per environment
- `CORS_ORIGINS` as a comma-separated list of exact HTTPS origins allowed to call the API
- `TRUST_PROXY` as the exact number of trusted reverse-proxy hops; leave it `0` when clients connect directly

Use a TLS endpoint, MongoDB network access rules, backups, and platform-managed secrets. Do not use the local Compose root account, the sample `.env.example` values, or the destructive seed command in production. Encode reserved characters in the MongoDB URI username and password.

Build the client separately, setting `VITE_API_BASE_URL` to the public HTTPS API origin in the build environment, then run `npm run build` and deploy the generated `dist` directory to a static host. Alternatively, configure that host to proxy `/api` to the API service over a private network. The API rate limiter uses an in-memory store; configure a shared store before running multiple API replicas.

The API health endpoints are:

- `/api/health/live` for process liveness
- `/api/health/ready` for readiness including MongoDB connectivity
- `/api/health` retained as a readiness-compatible endpoint

## Verification

- `npm test` runs the automated tests.
- `npm run build` builds the Vue client.
- `docker compose config` validates the local database configuration.
