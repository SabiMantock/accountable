# Deployment

How the team's Accountable runs on the web: one web service on Render, with its data and sign-in on Supabase. The summary and the index of area files are in `docs/spec.md`.

See also `architecture.md` for local mode and how the code fits together, `users.md` for signing in, and `data-and-api.md` for the tables and the migrations.

## Requirements

### Deployment (DEPLOY)

- **DEPLOY-1** The team's Accountable is one web service on Render's free plan, at its onrender.com address, over HTTPS. FastAPI serves both the built frontend and the API from that address. Any path outside `/api` that isn't a built file gets the app's page, so a link to `/deals/12` opens that deal.
- **DEPLOY-2** The built app keeps its data in Postgres on Supabase and signs people in with Supabase Auth. It reads three settings: `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. On Render they're entered in Render's dashboard. On this computer they're in `.env`, which git ignores.
- **DEPLOY-3** `render.yaml`, at the repo root, describes the service: how it's built and started, its health check (`GET /api/health`) and its settings. The three Supabase settings are listed there without values, so they're entered in Render and never written in the file.
- **DEPLOY-4** On Render, the service runs the database migrations as it starts, before it answers any request. A new database, one with no tables, gets every table and then the sample data, so the team starts with the sample data. Both go in one transaction, so if the sample data fails to load, the database is left with no tables and the next deploy tries again.
- **DEPLOY-5** The built app won't start, and says why, if any of the three settings is missing, if it can't reach Supabase, or if Supabase lets anyone sign up (decision 26). It never falls back to the local file or the local user.
- **DEPLOY-6** `npm start` runs the built app on this computer the way Render runs it: it builds the frontend, reads the settings from `.env` and serves the app and the API at http://127.0.0.1:8080, signed in against Supabase and working on the team's data. It runs no migrations. If the database isn't at this code's latest migration, it stops and says so, naming both, so a migration on a branch never reaches the team's data (decision 33).
- **DEPLOY-7** People are added in Supabase's dashboard, with an email and a password. Nothing needs setting up in Accountable for them: their first sign-in adds them and asks their name (USER-1).

## Design

### How it fits together

```
Chrome  --->  FastAPI on Render  --->  Postgres on Supabase
  |           the built frontend       (through the session pooler)
  |           and /api
  |
  +------->  Supabase Auth: signing in, from the browser, with the publishable key
```

- `npm run build` builds the frontend with `vite build` into `frontend/dist/`, which git ignores, and FastAPI serves it. One address means no cross-origin setup, as in local mode.
- The backend checks each request's token against Supabase's public signing keys (`users.md`), fetched at startup and kept, then fetched again every five minutes.
- It answers only its own host names: Render's address, from `RENDER_EXTERNAL_HOSTNAME`, which Render sets, and `127.0.0.1` and `localhost` for `npm start`. Any other `Host` gets a 400, as in local mode.
- SQLAlchemy keeps a small pool of connections to Supabase, well inside the free plan's limit.

### Render

`render.yaml` describes one web service on the free plan, deployed from the main branch whenever it changes:

- **Build**: installs the npm and Python packages, then runs `npm run build`.
- **Start**: runs the migrations, then starts uvicorn on all addresses at the port Render gives in `PORT`.
- **Health check**: `GET /api/health`.
- **Settings**: the Node.js version, and `TZ`, the team's time zone (STAGE-10), set to `America/New_York` until the team says otherwise. Python's version comes from `.python-version`, which Render reads. `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are listed with `sync: false`, so Render asks for their values and the file holds none.

If the new version fails to start, for example because a migration fails, Render keeps the previous version running. Postgres runs each migration in a transaction, so a failed one changes nothing.

### Supabase

Set up once, by hand, in Supabase's dashboard:

1. Make a project, and note its URL and its publishable key.
2. Switch off new sign-ups in its sign-in settings (decision 26).
3. Add each person under Users, with their email and a password, confirmed straight away so no email is sent.
4. Copy the session pooler's connection string, with the database password in it, as `DATABASE_URL` (decision 35).
5. Put the three settings in `.env` and in Render.

The first deploy then makes the tables and loads the sample data (DEPLOY-4). Until it has, `npm start` stops and says the database has no tables yet (DEPLOY-6).

**Row level security**: on Postgres, the migrations switch it on for every table, their own included, with no policies. Supabase's Data API, which anyone holding the publishable key can call, then finds no rows to read or change. The backend connects as the role that made the tables, which row level security doesn't limit.

## Decisions and limits

32. **One free web service.** FastAPI serves the built frontend as well as the API, so there's one service to deploy, one address and no cross-origin setup. Render's free plan stops the service after 15 minutes without a request, and the first request after that waits while it starts again, which can take about a minute. Supabase's free plan pauses a project after a week without use, and it's restarted from Supabase's dashboard. Paid plans remove both waits.
33. **Only Render migrates the team's database.** Render deploys only the main branch, so the team's database only ever gets merged migrations. `npm start` uses that same database, so it checks it rather than migrating it, and only runs code whose migrations Render has already applied. A new migration is tried on SQLite on its branch, and first meets Postgres when Render deploys it.
34. **Row level security with no policies.** Supabase publishes the tables through its Data API to anyone with the publishable key, and every browser has that key. Switching row level security on with no policies closes that door without changing how the backend reaches the data.
35. **The session pooler.** Supabase's direct connection uses IPv6 on the free plan, and Render's services reach the internet over IPv4. The session pooler works over IPv4 and behaves like a direct connection, so transactions and locks work as they do locally.
