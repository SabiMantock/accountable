# Data model and API

The database tables and the API between the frontend and the backend. The summary and the index of area files are in `docs/spec.md`.

See also `architecture.md` for how the servers fit together, `deployment.md` for the team's database on Supabase, `users.md` for signing in, `pipeline.md` for how `position` orders the cards, and each record's own file for its fields and rules.

## Design

### Data model

Postgres on Supabase for the team's data, and a SQLite file in local mode and in the tests, both through SQLAlchemy Core. Alembic migrations in `backend/migrations/` make and change the tables. Local mode runs them when the backend starts (RUN-3), Render runs them as the service starts (DEPLOY-4), and `npm start` only checks that the database is up to date (DEPLOY-6). On SQLite, every connection switches on foreign keys (`PRAGMA foreign_keys = ON`), since SQLite leaves them off by default and the delete rules depend on them, and uses a 5-second busy timeout and WAL journaling. Times are stored in UTC and shown in the browser's local time. Plain dates (close dates and follow-up dates) are stored as `YYYY-MM-DD`. Ids count up from 1 and are never reused.

**users**: `id`, `auth_id` (the person's Supabase user id, `local` for the local user, or empty for the sample data's teammates; unique when set), `email`, `name` (empty until the first sign-in asks for it, up to 100 characters), `created_at`, `updated_at`. The app never deletes a row, so a removed person's name stays on their records (USER-7). Only `npm run seed` and `npm run clear` empty it, in the local file, along with everything else.

**organizations**: `id`, `name` (not null), `website`, `industry`, `notes`, `created_at`, `updated_at`

**contacts**: `id`, `name` (not null), `email`, `phone`, `job_title`, `organization_id` (references organizations, **set null** on delete), `status` (`lead` | `qualified` | `customer`, default `lead`), `created_at`, `updated_at`

**deals**: `id`, `name` (not null), `organization_id` (**set null**), `contact_id` (**set null**), `stage` (not null, one of the six), `value` (integer dollars, not null, 0 or more), `probability` (integer 0 to 100, not null), `close_date` (date), `position` (integer, the card's place in its column), `created_at`, `updated_at`

**activities**: `id`, `type` (`note` | `call` | `email`), `contact_id` (**cascade**), `deal_id` (**cascade**), `description` (not null), `occurred_at` (not null), `follow_up_date` (date), `done` (boolean, default false), `created_at`, `updated_at`. Check constraints make exactly one of `contact_id` and `deal_id` set, and allow `done` only with a follow-up date.

Organizations, contacts, deals and activities also have `created_by` and `updated_by`, which reference `users` and are never empty (USER-3).

**stage_changes**: `id`, `deal_id` (**cascade**), `from_stage`, `to_stage`, `changed_at`

**contact_events**: `id`, `contact_id` (**cascade**), `kind` (`became_customer`), `deal_id` (**set null**), `deal_name` (a copy, so the entry still reads correctly if the deal is deleted), `occurred_at`

Check constraints also hold the allowed statuses, stages and activity types, a value of 0 or more and a probability from 0 to 100. Indexes on every foreign key, `created_by` and `updated_by` included, on `deals(stage, position)` and on `activities(follow_up_date)`.

On Postgres, every table, the migrations' own included, has row level security switched on with no policies (decision 34).

### API

JSON under `/api`. Every route but `GET /api/health` and `GET /api/config` needs a sign-in, sent as `Authorization: Bearer <token>` (AUTH-4).

| Method and path | Does |
|---|---|
| `GET /api/health` | Answers when the backend is ready |
| `GET /api/config` | Open to anyone. How the browser signs in: `{signIn: "local"}`, or `{signIn: "supabase", supabaseUrl, publishableKey}` |
| `GET /api/me` | The signed-in person, `{id, name, email}`. Adds their row at their first sign-in |
| `PATCH /api/me` | `{name}`: changes their name (USER-6). A blank name is refused with "Enter your name" |
| `GET /api/stages` | The six stages, in order, with their usual probabilities |
| `GET /api/organizations` | Every organization, with its contact count, open deal count and open value |
| `POST /api/organizations` | Adds one |
| `GET /api/organizations/{id}` | One organization, with its contacts and deals |
| `PATCH /api/organizations/{id}` | Changes the fields sent |
| `GET /api/organizations/{id}/delete-impact` | `{contacts, deals}`: what a delete would unlink |
| `DELETE /api/organizations/{id}` | Deletes it |
| `GET /api/contacts` | Every contact, with their organization's name |
| `POST`, `GET`, `PATCH`, `DELETE /api/contacts/{id}` | As for organizations. `GET` includes their organization and deals |
| `GET /api/contacts/{id}/delete-impact` | `{deals, activities}` |
| `GET /api/contacts/{id}/timeline` | Their timeline (ACT-3), newest first |
| `GET /api/deals` | Every deal, with its organization's and contact's names and its position |
| `POST`, `GET`, `PATCH`, `DELETE /api/deals/{id}` | As above. A `PATCH` that changes the stage applies STAGE-2 |
| `POST /api/deals/{id}/move` | `{stage, index}`: moves a card on the board (STAGE-2) |
| `GET /api/deals/{id}/delete-impact` | `{activities}` |
| `GET /api/deals/{id}/timeline` | Its timeline, newest first |
| `POST /api/activities` | Logs one, on a `contact_id` or a `deal_id` |
| `PATCH`, `DELETE /api/activities/{id}` | Edits (including `done`) or deletes one |
| `GET /api/dashboard` | Every figure, chart series and list on the dashboard |
| `GET /api/search?q=` | `{organizations, contacts, deals}`, each `{total, results}` with up to 5 results whose name contains `q` (SEARCH) |
| `POST /api/test/reset` | Test mode only, which only local mode can have, and a 404 otherwise. `{data: "sample" \| "empty" \| "large"}` replaces everything with that set of data. It can also start the local user with no name, for the first sign-in's tests |

Every organization, contact, deal and activity in a list, in a single record's reply and in a timeline carries `created_by` and `updated_by` as `{id, name}`. The short summaries inside other replies leave them out: an organization's contacts and deals, a deal's organization and contact, the dashboard's lists and the search results.

Errors:

- A field the backend refuses comes back as a 422 with `{detail, errors}`, one plain message per field, such as "Enter a name". A linked organization or contact that doesn't exist is refused the same way: "Choose an organization from the list".
- A missing record is a 404, and so is an id no record can have: anything but a whole number from 1 to 2^63 − 1, the largest the database holds.
- A request without a valid sign-in is a 401, with "Sign in to continue", and changes nothing.
- A request addressed to a host the backend doesn't answer (decision 14) is a 400.

The list endpoints return every record, and the frontend searches, sorts and pages them in the browser. At a few hundred records that's quicker than asking the server each time, and it keeps the API small.

In the frontend, `lib/api.ts` sends the sign-in token with every request. It turns a network failure or a 502, 503 or 504 into the server-down message (UI-6), in local mode's words or the built app's as `GET /api/config` said. If that answer hasn't come yet, `npm run dev` counts as local and the built app doesn't. Vite answers a proxied request with 502 when the backend is down. A 401 shows the sign-in screen (AUTH-5), a 404 becomes the not-found screen (UI-7), and a 422 becomes errors on the form's fields.

After any successful change, the frontend refreshes every cached query, so every screen shows the change on its next look. At a few hundred records that costs little, even over the internet, and it needs no list of which change touches what. Changes other people make show when a page next fetches its data, such as when it's opened again. Nothing updates live. Signing out clears the cache (AUTH-6). A deleted record's own query is dropped rather than refetched. A pipeline move is the exception: it updates the cached deals list straight away and rolls back if the server says no.

## Decisions and limits

15. **Migrations.** The tables are made and changed by Alembic migrations, so the team's data survives every change to them. Each migration has to work on SQLite and on Postgres. A file made before migrations existed is recognised by its tables and brought up to date like any other (RUN-3).
36. **The last save wins.** Two people can have the same record open. An edit sends only the fields it changed, so two edits to different fields both stick, and for the same field the later save wins, without a warning. At a small team's pace that's rare enough to leave for now.
