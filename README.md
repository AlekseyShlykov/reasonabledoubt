# Reasonable Doubt

A narrative game about AI predictions and human judgment. Each playthrough contains five random cases from a pool of nine, with seven interface languages.

## Hosting and storage

The game, its API, and PostgreSQL run together in the [Verdict Railway project](https://railway.com/project/b336a3ba-d0e7-4ae0-b06e-55a18ef36837).

- Game: https://verdict-production-ee0e6cf8.up.railway.app
- Health check: `/api/health` (also checks PostgreSQL connectivity).
- `verdict` serves the Next.js static export and the Express API.
- `Postgres` holds player sessions, verdicts, decision times, completion state, and community votes on a persistent volume.
- The API connects through Railway private networking using `DATABASE_URL=${{Postgres.DATABASE_URL}}`.
- Tables and indexes are created automatically at server startup from `database/schema.sql`. Startup never inserts sample votes.

Supabase is no longer required. The former Supabase project was unavailable during migration; the owner chose to start without its data.

## Local development

```bash
npm ci
npm run dev
```

The local `.env.local` can point `NEXT_PUBLIC_API_URL` at the hosted Railway API, so frontend development needs no local database. To run the API locally as well, copy `.env.example` to `.env.local`, configure a reachable PostgreSQL `DATABASE_URL`, and run `npm run dev:api` in a second terminal. Use `NEXT_PUBLIC_API_URL=http://localhost:3001` for that setup.

```bash
npm run build            # Next.js static export in out/
npm start                # Express API + out/ on PORT (default 3001)
npm run lint
npx tsc --noEmit
npm run db:migrate       # Initialize tables explicitly (also happens at startup)
npm run verify:database  # Read-only connectivity and table counts
npm run test:database    # Integration tests against DATABASE_URL or TEST_DATABASE_URL
```

Database tests create uniquely named fixtures and remove them afterward. `npm run seed:caseVotes` deliberately inserts 90 synthetic votes; use it only when sample data is wanted.

## Environment variables

| Variable | Visibility | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Server only | PostgreSQL connection string; use the Railway reference above |
| `ADMIN_PASSWORD` | Server only | Password for `/admin`; checked by the API |
| `PORT` | Server only | API/static server port; Railway uses `8080` |
| `NEXT_PUBLIC_API_URL` | Public, build time | API origin; empty means the site's own origin |
| `NEXT_PUBLIC_SITE_URL` | Public, build time | Site origin for social preview images |

Never put database credentials or the admin password in a `NEXT_PUBLIC_*` variable. The generated admin password is stored in the ignored local `.env.local` and in the Railway service variables.

## GitHub Pages and itch.io

Static hosting remains supported; both versions use the same Railway API and database. These builds need `NEXT_PUBLIC_API_URL` set to the public Railway origin. The API supports CORS without cookies, including the itch.io iframe.

The GitHub Pages workflow uses the deployed Railway URL by default; set the repository **variable** `NEXT_PUBLIC_API_URL` to override it. No Supabase or admin password Actions secrets are needed. Enable **Settings → Pages → Source → GitHub Actions** and push to `main` to publish.

```bash
npm run build:itch
```

This produces `reasonable-doubt-itch.zip` with relative asset paths and HTML navigation. The configured API origin is baked into the build; uploading a rebuilt archive updates an existing itch.io game.

## Deploying changes to Railway

The Railway service settings use Railpack, build with `npm run build`, start with `npm start`, and check `/api/health`. Upload local source with explicit project/environment/service scope:

```bash
railway up --project b336a3ba-d0e7-4ae0-b06e-55a18ef36837 --environment a16d9b73-e0ff-4a30-9ff7-ad8d13d1888a --service 7bd2e1d3-f58e-4654-88ff-aa03dd20c191 --detach
```

Verify the submitted deployment reaches `SUCCESS`. `.railwayignore` excludes local secrets and build outputs. The current service deploys from uploaded local source; a GitHub push alone does not redeploy Railway.

## Project layout

- `src/app/`: title, intro, gameplay, results, and admin pages.
- `src/lib/api.ts`: browser API requests; no database client or credentials.
- `src/lib/storage.ts`: local progress and case order.
- `server/`: Express API, PostgreSQL pool, startup migration, integration tests.
- `database/schema.sql`: PostgreSQL application tables and indexes.
- `public/data/`: translations, case narratives, and numerical case logic.
- `scripts/`: database checks, explicit sample votes, and itch.io packaging.

Created by Alex Shlykov.
