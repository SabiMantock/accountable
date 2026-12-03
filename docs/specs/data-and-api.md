# Data model and API

The database tables and the API between the frontend and the backend. The summary and the index of area files are in `docs/spec.md`.

See also `architecture.md` for how the servers fit together, `pipeline.md` for how `position` orders the cards, and each record's own file for its fields and rules.

## Design

### Data model

SQLite through SQLAlchemy Core. The tables are created when the backend starts, if they don't exist yet. Every connection switches on foreign keys (`PRAGMA foreign_keys = ON`), since SQLite leaves them off by default and the delete rules depend on them, and uses a 5-second busy timeout and WAL journaling. Times are stored in UTC and shown in the computer's local time. Plain dates (close dates and follow-up dates) are stored as `YYYY-MM-DD`. Ids count up from 1 and are never reused.

**organizations**: `id`, `name` (not null), `website`, `industry`, `notes`, `created_at`, `updated_at`

**contacts**: `id`, `name` (not null), `email`, `phone`, `job_title`, `organization_id` (references organizations, **set null** on delete), `status` (`lead` | `qualified` | `customer`, default `lead`), `created_at`, `updated_at`

**deals**: `id`, `name` (not null), `organization_id` (**set null**), `contact_id` (**set null**), `stage` (not null, one of the six), `value` (integer dollars, not null, 0 or more), `probability` (integer 0 to 100, not null), `close_date` (date), `position` (integer, the card's place in its column), `created_at`, `updated_at`

**activities**: `id`, `type` (`note` | `call` | `email`), `contact_id` (**cascade**), `deal_id` (**cascade**), `description` (not null), `occurred_at` (not null), `follow_up_date` (date), `done` (boolean, default false), `created_at`, `updated_at`. Check constraints make exactly one of `contact_id` and `deal_id` set, and allow `done` only with a follow-up date.

**stage_changes**: `id`, `deal_id` (**cascade**), `from_stage`, `to_stage`, `changed_at`

**contact_events**: `id`, `contact_id` (**cascade**), `kind` (`became_customer`), `deal_id` (**set null**), `deal_name` (a copy, so the entry still reads correctly if the deal is deleted), `occurred_at`

Check constraints also hold the allowed statuses, stages and activity types, a value of 0 or more and a probability from 0 to 100. Indexes on every foreign key, on `deals(stage, position)` and on `activities(follow_up_date)`.

### API

JSON under `/api`.

| Method and path | Does |
|---|---|
| `GET /api/health` | Answers when the backend is ready |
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
| `POST /api/test/reset` | Test mode only, and a 404 otherwise. `{data: "sample" \| "empty" \| "large"}` replaces everything with that set of data |

Errors:

- A field the backend refuses comes back as a 422 with `{detail, errors}`, one plain message per field, such as "Enter a name". A linked organization or contact that doesn't exist is refused the same way: "Choose an organization from the list".
- A missing record is a 404, and so is an id no record can have: anything but a whole number from 1 to 2^63 − 1, the largest the database holds.
- A request addressed to any host but `127.0.0.1` or `localhost` is a 400.

The list endpoints return every record, and the frontend searches, sorts and pages them in the browser. At a few hundred records that's quicker than asking the server each time, and it keeps the API small.

In the frontend, `lib/api.ts` turns a network failure or a 502, 503 or 504 into the server-down message (UI-6). Vite answers a proxied request with 502 when the backend is down. A 404 becomes the not-found screen (UI-7), and a 422 becomes errors on the form's fields.

After any successful change, the frontend refreshes every cached query, so every screen shows the change on its next look. At a few hundred records on a local server that costs nothing noticeable, and it needs no list of which change touches what. A deleted record's own query is dropped rather than refetched. A pipeline move is the exception: it updates the cached deals list straight away and rolls back if the server says no.

## Decisions and limits

15. **No database migrations yet.** Tables are created when the backend starts. Before real data goes in for good, a migration tool such as Alembic should be added, so later changes to the tables keep it.
