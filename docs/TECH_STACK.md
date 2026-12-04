This project will use the following high level technical stack:

1. Node.js 26, the current LTS (24 or later works) / TypeScript for the frontend, using React and Vite, in `frontend/`
2. Python 3.12 for the backend using uv, with FastAPI, in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root

The frontend gets its data from the backend's JSON API. The backend uses SQLAlchemy Core with no raw SQL, and Alembic migrations, so the same code runs on two databases: a local SQLite file for `npm run dev` and the tests, and Supabase's Postgres for the team's shared copy. It fills a new database with the sample data.

Prefer popular, well-supported libraries to custom code, such as for the data tables, the charts and the drag-and-drop pipeline. Don't hand-roll what a mature library does well.

The team's copy runs on Render, described by `render.yaml`, with Supabase providing sign-in (email and password, through Supabase Auth) and the Postgres database. `npm run dev`, the seed and clear commands and the tests run in local mode instead: the SQLite file and a built-in local user, with no password and no connection to Supabase.

Commands are npm scripts in a `package.json` at the repo root, with `frontend/` as an npm workspace, so they work the same on Mac, Linux and Windows:

- `npm run dev` starts the backend and the frontend together
- `npm test` runs all the tests and fails if any test fails
- `npm run check` runs every check (formatting, linting, types, secrets and the tests) and fails if any fails
- `npm run seed` resets the database to the sample data
- `npm start` builds the frontend and runs the built app on this computer against Supabase, with the settings in `.env`

`docs/STATUS.md` says how to run the app. `README.md` is the course's own guide, so leave it as it is.

Testing will cover:

1. Unit tests for the frontend, using Vitest
2. Unit tests for the backend, using pytest
3. End-to-end tests of the whole app in a browser, in `e2e/`, using Playwright Test (`@playwright/test`) with the installed Google Chrome. They start the app themselves, so `npm test` needs nothing else running.

The tests use a database of their own, so running them never changes your data.
