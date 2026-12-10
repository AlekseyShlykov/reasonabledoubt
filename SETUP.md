# Setup

The deployed game and PostgreSQL database live in the [Verdict Railway project](https://railway.com/project/b336a3ba-d0e7-4ae0-b06e-55a18ef36837). See [README.md](README.md) for all commands and hosting options.

## Frontend development using the hosted API

```bash
npm ci
npm run dev
```

Set this public origin in `.env.local`:

```env
NEXT_PUBLIC_API_URL=https://verdict-production-ee0e6cf8.up.railway.app
```

Open http://localhost:3000. Sessions and votes are written to the hosted database.

## Local API and database

Copy `.env.example` to `.env.local`, set `DATABASE_URL` to a reachable PostgreSQL instance and choose `ADMIN_PASSWORD`. Run `npm run dev:api` alongside `npm run dev`. Database tables are initialized automatically.

## New Railway installation

1. Add a PostgreSQL service named `Postgres` with a persistent volume.
2. Add the application service and deploy this repository.
3. Set `DATABASE_URL` to `${{Postgres.DATABASE_URL}}`, set a private `ADMIN_PASSWORD`, and set `PORT=8080`.
4. Leave `NEXT_PUBLIC_API_URL` empty for the same-origin Railway site.
5. Generate a public domain targeting port 8080 and set `NEXT_PUBLIC_SITE_URL` to it.
6. Wait for `/api/health` and the deployment to become healthy.

In the service settings, choose Railpack, set build command `npm run build`, start command `npm start`, and health check `/api/health` with a 120-second timeout.

The schema is in `database/schema.sql`. Supabase is no longer used. This installation starts without historical data, as requested after the old Supabase endpoint proved unavailable.

## Admin

Open `/admin` and enter `ADMIN_PASSWORD` from the local ignored `.env.local` or the Railway application's variables. Authentication runs on the server. Sessions and CSV data require that password; public endpoints expose only aggregate statistics.
