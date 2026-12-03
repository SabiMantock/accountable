# Spec: Accountable

This document describes Accountable as it stands today: the problem it solves, how it behaves and how it looks. It's the authority on what the product does. A change that adds or alters behavior updates this document in the same branch, so it describes the product as it will be once the change is merged. The stack is in `docs/TECH_STACK.md`, the look follows the `brand` skill, and what has been built and checked is in `docs/STATUS.md`.

The product section says what Accountable is for and who uses it. Part 1 lists the requirements, each with an ID so plans and tests can refer to it. Part 2 is the design. Part 3 records the decisions behind the design and the limits they leave.

---

# The product

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## What Accountable is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for one person, running on their own computer: a private Salesforce that does the everyday CRM essentials well. It should feel sharp, modern and professional, and be a pleasure to use.

## Who uses it

- One salesperson, using Accountable on their own computer every day, with up to a few hundred organizations, contacts and deals each, plus their activities. The rest of the sales team joins later.
- No other systems are involved.
- It's built and tested for Google Chrome, on laptop and desktop screens.

## Five sections and four kinds of record

- **Dashboard**, the landing page: how sales are going at a glance.
- **Organizations**: the companies we do business with.
- **Contacts**: the people we deal with, including leads and customers. A lead is a contact with the Lead status, so there's no separate list of leads.
- **Deals**: the potential sales, each with a stage, value and close date.
- **Pipeline**: the deals as cards on a board, one column per stage.

The four kinds of record are organizations, contacts, deals and activities. An activity is a note, call or email logged on a contact or a deal, with an optional follow-up date. Part 1 says exactly how each one behaves.

## Not in Accountable yet

- Sign-in, user accounts, several people sharing the same data, or a record of who did what.
- Reaching Accountable from anywhere but the computer it runs on.
- A layout for phones.
- Following the computer's own light or dark setting. Accountable has its own toggle (MODE).
- AI features.
- Email, calendar or phone integrations.
- Currencies other than US dollars.
- Reports beyond the dashboard.
- Tags or custom fields.
- Changing the pipeline stages or their usual probabilities.
- Importing or exporting data.

---

# Part 1: Requirements

## Running and data (RUN)

- **RUN-1** `npm run dev`, run from the repo root on Mac, Linux or Windows, starts the backend and the frontend together. Once both are ready it opens the dashboard in Google Chrome, or in the default browser if Chrome isn't found. The first run installs what's missing by itself. The only prerequisites are Node.js 24 or later and uv. If either is missing, it says how to install it, and if a port it needs is already in use, it names the port.
- **RUN-2** Once it's installed, nothing needs an internet connection. The fonts and every other asset are bundled with the app.
- **RUN-3** The data lives in one SQLite file, `data/accountable.db`, which git ignores. If the file doesn't exist when the backend starts, the backend creates it and fills it with the sample data. A file that already exists is left as it is, even an empty one left by `npm run clear`.
- **RUN-4** Every change is saved as soon as the user saves it. It's still there after a browser refresh and after the app restarts.
- **RUN-5** `npm run seed` replaces all the data with fresh sample data. `npm run clear` deletes all the data so the user can start empty. Each command says what it will do and asks the user to type `yes`. Any other answer prints "Cancelled. Nothing was changed." and changes nothing. Both work while the app is running, and the browser shows the new data after a refresh.
- **RUN-6** The tests use a database and ports of their own, so they never touch `data/accountable.db`, and `npm test` works while the app is running.

## Records and fields (DATA)

Required fields are marked. Every text field is trimmed, and a field left blank is stored as empty.

**Organization**

| Field | Rules |
|---|---|
| Name (required) | Up to 200 characters |
| Website | Optional, up to 2,000 characters. Must look like a web address and start with `http://` or `https://` once saved. If the user types `northwind.com`, it's saved as `https://northwind.com` |
| Industry | Optional free text, up to 200 characters. The field suggests the industries already in use |
| Notes | Optional, several lines, up to 5,000 characters |

**Contact**

| Field | Rules |
|---|---|
| Name (required) | Up to 200 characters |
| Email | Optional, up to 200 characters. Must look like an email address (something@something.something) |
| Phone | Optional free text, up to 200 characters |
| Job title | Optional, up to 200 characters |
| Organization | Optional. Chosen from a searchable list of organizations |
| Status | Lead, Qualified or Customer. New contacts start as Lead |

**Deal**

| Field | Rules |
|---|---|
| Name (required) | Up to 200 characters |
| Stage (required) | New, Qualified, Proposal, Negotiation, Won or Lost. Starts as New, or as the column's stage when it's added on the pipeline |
| Value (required) | Whole US dollars, from 0 to $9,007,199,254,740,991, the largest whole number a browser holds exactly. The field accepts `48000`, `48,000` and `$48,000` |
| Probability of close | A whole number from 0 to 100. Starts at the stage's usual probability |
| Close date | Optional. The expected close date while the deal is open, and the actual one once it's won or lost |
| Organization | Optional. Chosen from a searchable list of organizations |
| Main contact | Optional. Contacts at the chosen organization are listed first. If the user picks a contact while the organization is empty, the organization fills in with the contact's |

**Activity**

| Field | Rules |
|---|---|
| Type (required) | Note, Call or Email. Starts as Note |
| Relates to | The contact or the deal it was logged on, never both. Set by the page it's logged from |
| Description (required) | Up to 5,000 characters |
| When (required) | A date and time. Starts as now and can be in the past or the future |
| Follow-up date | Optional |
| Done | Only for an activity with a follow-up date. Starts as not done |

## Stages and deal rules (STAGE)

- **STAGE-1** The stages, in order, and their usual probabilities of close:

  | Stage | New | Qualified | Proposal | Negotiation | Won | Lost |
  |---|---|---|---|---|---|---|
  | Probability | 5% | 20% | 40% | 70% | 100% | 0% |

  New to Negotiation are the **open** stages. Won and Lost are **closed**.
- **STAGE-2** A deal can change stage by being dragged on the pipeline, from its card's menu, from its own page, or from the edit form. Every one of these applies the same rules in a single save:
  - The probability becomes the new stage's usual one, unless the same save sets the probability by hand.
  - An entry such as "Moved from Proposal to Negotiation" is recorded with the time of the change.
  - If the new stage is Won or Lost, the close date becomes today, unless the same save sets the close date.
  - On the pipeline, the card goes where it was dropped. Otherwise it goes to the top of its new column.
- **STAGE-3** In the edit form, choosing a new stage fills in the new probability straight away, and also today's date as the close date for Won or Lost. The user sees both before saving and can change them. What the form shows when it's saved is what's stored.
- **STAGE-4** A probability set by hand is kept until the stage changes. Editing any other field leaves it alone.
- **STAGE-5** A deal moved from Won or Lost back to an open stage keeps its close date until someone changes it.
- **STAGE-6** Whenever a deal is saved at Won with a main contact who isn't a customer, that contact becomes a customer. A "Became a customer" entry naming the deal then appears in the contact's timeline. This covers moving a deal to Won, adding a deal straight into Won, and changing the main contact of a deal that's already won. Moving a deal out of Won doesn't change the contact back.
- **STAGE-7** Adding a deal isn't a change of stage, so it doesn't record a "Moved from" entry. Saving a deal at the stage it's already at isn't one either.
- **STAGE-8** A deal is **late** when it's at an open stage and its close date is before today. A late deal shows a "Late" badge next to its close date in the deals table, on its pipeline card and on its page.
- **STAGE-9** A deal's **expected revenue** is its value times its probability of close. Totals are added up first and rounded to whole dollars only for display.
- **STAGE-10** "Today" is the date on the computer Accountable runs on.

## Tables (TBL)

- **TBL-1** Organizations, Contacts and Deals each have a table with a search box, sortable columns, a "New organization" (or contact, or deal) button, and an Edit and a Delete button on each row. A table shows 25 rows a page, with Previous and Next buttons and a line such as "26–50 of 132".
- **TBL-2** Search ignores case, matches any part of the searched columns, filters as the user types, and goes back to page 1.
- **TBL-3** Clicking a column heading sorts by that column in ascending order, and clicking it again sorts in descending order. Only one column is sorted at a time, an arrow shows which one and which way, and empty values go last either way. Text sorts A to Z ignoring case.
- **TBL-4** Each record's name links to its own page.
- **TBL-5** An empty table says so and offers the New button: "No deals yet." A search with no results says "No deals match "acme"" and offers a Clear search button.
- **TBL-6** After a new record is saved from a table, the table stays put and a message confirms it ("Northwind Traders added"), with a link to open the record.
- **TBL-7** The columns, what search looks in, and the default sort:

  | Table | Columns | Search looks in | Default sort |
  |---|---|---|---|
  | Organizations | Name, Industry, Website, Contacts (count), Open deals (count), Open value | Name, industry, website | Name, A to Z |
  | Contacts | Name, Status, Organization, Job title, Email, Phone | Name, email, phone, job title, organization | Name, A to Z |
  | Deals | Name, Stage, Value, Probability, Expected revenue, Close date, Organization, Main contact | Name, organization, main contact | Name, A to Z |

  A missing organization shows as "No organization" and a missing main contact as "No contact".

## Organizations (ORG)

- **ORG-1** An organization's page shows its name, industry, website (opening in a new tab) and notes, with Edit and Delete buttons.
- **ORG-2** It lists the organization's contacts (name, status, job title, email) and its deals (name, stage, value, close date, late badge), with the number and total value of its open deals. Each one links to its page.
- **ORG-3** "New contact" and "New deal" buttons on the page open the form with this organization already filled in.

## Contacts (CON)

- **CON-1** The contacts table has a status filter: All, Lead, Qualified and Customer, each showing its count. The filter works together with search, and each count follows the search, so it matches the rows the filter will show. The filter is kept in the page address (for example `/contacts?status=lead`).
- **CON-2** A contact's page shows their name, status, job title, organization (a link, or "No organization"), email (a mailto link) and phone (a tel link), with Edit and Delete buttons.
- **CON-3** It lists the deals where they're the main contact, and shows their timeline (ACT-3) with a form to log an activity.

## Deals (DEAL)

- **DEAL-1** A deal's page shows its name, stage, late badge, value, probability of close, expected revenue, close date, organization and main contact, with Edit and Delete buttons.
- **DEAL-2** The page has a stage control listing all six stages. Choosing one changes the stage under the STAGE-2 rules.
- **DEAL-3** It shows the deal's timeline with a form to log an activity.

## Pipeline (PIPE)

- **PIPE-1** The board has six columns in stage order, Won and Lost included. Each column's heading shows the stage, its number of deals, their total value and their expected revenue. Above the board, a summary shows the number, total value and expected revenue of the open deals.
- **PIPE-2** Every column shows all of its deals and scrolls up and down on its own. The board fills the window's height. At 1440 pixels wide all six columns fit without scrolling sideways. In a narrower window the board scrolls sideways and the page doesn't.
- **PIPE-3** A card shows the deal's name, organization (or "No organization"), value, probability, close date and late badge. Its name opens the deal's page.
- **PIPE-4** Dragging a card to another column and dropping it anywhere in that column changes the deal's stage (STAGE-2) and puts the card where it was dropped. Dragging a card higher or lower in its own column changes its place. Either way the card stays where it was dropped after a refresh. In detail:
  - Where a card lands follows the pointer's height: below every card whose middle is above the pointer. Dropped in the gap between two cards, it lands between them. Dropped on a column's heading, it lands at the top, or above the first card in view when the column is scrolled down.
  - Let go in the gap between two columns, the card lands where the board last showed it.
  - Let go off the board, or put back with Escape, the card goes back to where it was and nothing is saved. While the pointer is off the board, the board shows the card back in its own place.
- **PIPE-5** The board's and the columns' figures change as soon as the card is dropped, before the server replies. If the save fails, the card goes back to where it was and an error message says so.
- **PIPE-6** Each card has a menu with "Move to" and the other five stages, and "Open deal". Moving a card from the menu puts it at the top of the new column.
- **PIPE-7** Each column has an "Add deal" button that opens the New deal form with that stage chosen. The new card appears at the top of the column.

## Activities and timelines (ACT)

- **ACT-1** A contact's page and a deal's page each have a form to log an activity: type, description, when (starting as now) and an optional follow-up date.
- **ACT-2** A timeline lists entries newest first. Entries made at the same moment keep the order they happened in, so "Became a customer" sits above the "Moved from Negotiation to Won" that caused it. There are three kinds of entry:
  - An activity shows its type, when it happened, its description and, if it has one, its follow-up date with a "Done" checkbox, plus Edit and Delete buttons.
  - A stage change reads "Moved from Proposal to Negotiation", with when it happened.
  - "Became a customer" names the deal that was won. This entry appears on contact timelines only.
- **ACT-3** A contact's timeline also shows the activities and stage changes of every deal where they're the main contact, each labelled with the deal's name as a link. If a deal's main contact changes, those entries move to the new contact's timeline with it.
- **ACT-4** An activity can be edited in place, with the same fields as the log form. Deleting one asks first (DEL-1).
- **ACT-5** An activity with a follow-up date that isn't done is an **open follow-up**. It's overdue if its date is before today, due today, or upcoming. It can be marked done from the dashboard or from a timeline, and unmarked from a timeline. Removing the follow-up date from an activity removes the follow-up too.

## Deleting (DEL)

- **DEL-1** Every delete asks first, in a dialog that names the record and says, with numbers, what happens to the records linked to it. Cancel has focus when the dialog opens. Nothing changes until the user chooses Delete.
- **DEL-2** Deleting an organization keeps its contacts and deals, which then show "No organization". Example: "Delete Northwind Traders? 3 contacts and 2 deals will be kept without an organization."
- **DEL-3** Deleting a contact keeps the deals where they were the main contact, which then show "No contact". It deletes the activities logged on the contact and their "Became a customer" entries. Activities logged on their deals stay with the deals. Example: "Delete Ana Ruiz? 2 deals will be kept without a contact. 5 activities logged on this contact will be deleted."
- **DEL-4** Deleting a deal deletes its activities and its stage changes. Its main contact stays a customer. Example: "Delete Acme renewal? 4 activities logged on this deal will be deleted."
- **DEL-5** Deleting an activity deletes only that activity. Example: "Delete this call from 14 Nov 2026?"
- **DEL-6** The wording handles one and none correctly: "1 contact will be kept without an organization", and "Nothing else is linked to it" when there's nothing.
- **DEL-7** Deleting a record from its own page goes back to its table afterwards.

## Dashboard (DASH)

- **DASH-1** The dashboard is the landing page, at `/`.
- **DASH-2** Four headline figures:
  - **Open pipeline**: the total value of the open deals, with their number and how many are late ("21 open deals, 4 late").
  - **Expected revenue**: the open deals' expected revenue, labelled "Value times probability of close".
  - **Won this month**: the total value of deals won this calendar month and their number, with last month's total beside it for comparison.
  - **Follow-ups**: the number overdue, with the number due today and the number upcoming (after today).
- **DASH-3** A **line chart** of revenue won each month over the last 12 months, the current month included. A won deal counts in the month of its close date.
- **DASH-4** A **bar chart** of the number of deals won and lost each month over the same 12 months, each counted in the month of its close date.
- **DASH-5** A **funnel** showing, for each stage from New to Won, the total value and number of deals that reached it. A deal has reached a stage if it's at that stage or a later one, or was at that stage or a later one at some point. A lost deal counts for the furthest open stage it reached, and one that went straight to Lost counts for New only. A deal once won counts for Won even if it was reopened. For each stage after New, the funnel shows the share of the previous stage's value that carried on ("93% carried on"), left out when the previous stage's value is $0.
- **DASH-6** A **follow-ups** list of every open follow-up, grouped as Overdue, Today, Next 7 days (tomorrow to a week from today) and Later. Each one shows its description, the contact or deal it's on (as a link), its date and how late it is ("3 days overdue"), and a checkbox to mark it done.
- **DASH-7** **Recent activity**: the 10 latest activities and stage changes timed at or before now, newest first, each linking to its contact or deal.
- **DASH-8** The figures match the data and are fetched again whenever the dashboard is opened, so a deal just won or a follow-up just logged shows straight away.
- **DASH-9** With no data, every figure shows $0 or 0, and each chart and list says there's nothing yet ("No deals won yet").

## Look and wording (UI)

- **UI-1** The look follows the `brand` skill and Part 2 of this spec, in light mode and in dark mode (MODE). Accountable is designed for laptop and desktop screens 1280 pixels wide or more.
- **UI-2** Dates read like 14 Nov 2026. A date with a time reads like 14 Nov 2026, 15:30, in 24-hour time.
- **UI-3** Money always shows its currency, in whole US dollars: $48,000. Chart axes can shorten it to $48K.
- **UI-4** Labels are short and plain, with no jargon and no exclamation marks. Buttons say what they do: "New deal", "Save", "Cancel", "Delete", "Log activity", "Mark done".
- **UI-5** Form errors appear under their field when the user saves ("Enter a name", "Enter a value of $0 or more"), and focus goes to the first field with an error. The same goes for an error the server finds. An error with no field of its own shows at the top of the form.
- **UI-6** If the backend can't be reached, a message says so in plain words: "Accountable's server isn't responding. Check that `npm run dev` is still running, then try again." Any other server error reads like "Something went wrong on the server (500). Try again."
- **UI-7** A record that doesn't exist, for example one that was just deleted, shows "This deal doesn't exist. It may have been deleted." with a link back to its table. So does an address with an id no record can have, such as `/deals/abc` or `/deals/99999999999999999999`. An address that matches no screen shows "This page doesn't exist." with a link to the dashboard.

## Light and dark mode (MODE)

- **MODE-1** Every page has a toggle in the top bar, just left of "New deal", that switches between light mode and dark mode. It's an icon button showing a moon in light mode and a sun in dark mode, and its name and tooltip say "Switch to dark mode" or "Switch to light mode". The whole app switches at once, without reloading, so the search, filter, table page and scroll position stay as they were.
- **MODE-2** Light mode is the default: Accountable opens in light mode until the toggle is used. It doesn't follow the computer's own light or dark setting.
- **MODE-3** The choice is remembered in the browser. It's still there after a refresh, in a new tab and after the app restarts, and each page opens straight in the chosen mode, without showing the other one first. `npm run seed` and `npm run clear` don't change it.
- **MODE-4** Everything follows the mode: every screen, panel, table, form, dialog, menu, calendar, tooltip, message, badge and chart, and the parts Chrome draws itself, such as scrollbars.
- **MODE-5** Light mode looks exactly as it did before dark mode was added, apart from the toggle and the muted text on the pipeline's lanes (`--ink-muted-on-lane`), which is one shade darker so it meets A11Y-3 on a lane tinted under a dragged card.

## Keyboard and accessibility (A11Y)

- **A11Y-1** Everything can be done with the keyboard alone, in a sensible tab order. The first tab stop is a "Skip to main content" link.
- **A11Y-2** Every focusable element shows a clear focus ring when it's reached from the keyboard.
- **A11Y-3** Text meets WCAG AA contrast in light mode and in dark mode: 4.5:1 for body text and 3:1 for large text (24 pixels, or 19 pixels bold).
- **A11Y-4** Dialogs keep focus inside them, close with Escape and return focus to whatever opened them. A form dialog opens with focus in its first field.
- **A11Y-5** Sortable headings are buttons, and say which way they're sorted to screen readers.
- **A11Y-6** Icon-only buttons have a name that includes the record, such as "Edit Northwind Traders".
- **A11Y-7** On the pipeline, a focused card can be picked up with Space, moved between and within columns with the arrow keys, dropped with Space and put back with Escape, and each step is announced. The card's menu gives a second way to change stage.
- **A11Y-8** Each chart has a name, a one-line summary, and its figures as a table that screen readers can read. Meaning never depends on color alone: stages and statuses always carry their name.
- **A11Y-9** Animations are short, and are turned off when the computer asks for reduced motion.

## Speed (PERF)

- **PERF-1** With 300 organizations, 300 contacts, 300 deals and 2,000 activities, every page shows its data within one second of opening on a typical laptop.
- **PERF-2** Search, sorting and paging respond as the user types or clicks, with no visible wait.
- **PERF-3** Dropping a card updates the pipeline's figures immediately.

---

# Part 2: Design

## How it fits together

```
Chrome  --->  Vite dev server (React app)  --- /api --->  FastAPI  --->  SQLite file
              127.0.0.1:5173                proxy         127.0.0.1:8000  data/accountable.db
```

- The browser only talks to the Vite server. Vite passes every `/api` request to FastAPI, so there's one address and no cross-origin setup.
- Both servers listen on `127.0.0.1` only, so nothing outside the computer can reach them.
- The backend answers only requests addressed to `127.0.0.1` or `localhost`, and any other `Host` gets a 400. That stops a web page from reaching it by pointing its own domain at 127.0.0.1 (DNS rebinding). Vite checks the `Host` itself too. The backend reads only JSON bodies sent as `application/json` and approves no cross-site (CORS) requests, so another site can't post a form to it.
- The backend owns every rule in Part 1: stage changes, probabilities, close dates, customers, delete counts and the dashboard's figures. The frontend shows the results and only works out what it needs for an instant response, such as the pipeline's totals after a drop.
- Each request gets one connection and one transaction. A request that can change data takes SQLite's write lock as it starts (`BEGIN IMMEDIATE`), so two saves at the same time wait for each other, up to 5 seconds, instead of failing with "database is locked". A read never waits. A save is committed before its reply goes out, so a refetch straight after it sees the change.

### Folders

```
package.json        npm scripts, with frontend/ as a workspace
scripts/dev.mjs     starts both servers and opens the browser
scripts/test.mjs    runs the three test suites in turn
scripts/check.mjs   runs every check in turn, the tests included
lefthook.yml        the pre-commit hook
.github/workflows/  ci.yml, which runs every check but the end-to-end tests on each push
.claude/hooks/      Claude Code's hooks
.claude/agents/     Claude Code's subagents: reviewer and ui-check
frontend/           React 19, Vite 8 and TypeScript 7
  src/features/     one folder per area: its pages, forms, data hooks and logic
  src/ui/           generic pieces that know nothing about deals or contacts
  src/lib/          the API client, formatting, form helpers, the delete wording and the light
                    or dark mode
  src/styles/       design tokens for both modes, and global styles
backend/            FastAPI app on Python 3.12: settings, database, field rules, sample data,
                    the seed and clear command
  crm/              the CRM: one module per resource, the stage rules and the tables
backend/tests/      pytest
e2e/                Playwright Test
data/               the SQLite file (git ignores it)
pyproject.toml, uv.lock
```

### How the code is organized

- **Backend, by business area.** `backend/crm/` holds the CRM. Each resource (organizations, contacts, deals, activities and the dashboard) is one module with its Pydantic models, its queries and its routes. `crm/stages.py` holds the stage rules, since the create, edit and move routes all use them, and `crm/tables.py` holds the whole schema. ERP will go in `backend/erp/` beside it, sharing `db.py`, `settings.py` and `fields.py`.
- **Frontend, by feature.** A feature can use `ui/`, `lib/` and another feature's `api.ts`; the pipeline reads deals through `features/deals/api.ts`. A new area is a new folder and a line in `routes.tsx`.
- **Ready for Postgres.** There's no SQLite-only SQL outside the pragmas in `backend/db.py`, every table is on one SQLAlchemy MetaData, and every route takes its connection through `Conn` in `backend/db.py`, so a sign-in check can be added the same way later.
- **Kept out:** repository or service layers, base classes for create, read, update and delete, generic resource factories, a dependency injection framework, and a state library beside TanStack Query.

### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs `scripts/dev.mjs`, which uses only Node's built-in modules so it can work before anything is installed. It checks for Node 24+ and uv, and checks that ports 8000 and 5173 are free. If `node_modules` is missing it runs `npm install`. Then it starts the backend with `uv run uvicorn` (uv installs Python 3.12 and the Python packages by itself), waits until `GET /api/health` answers, starts Vite and opens the dashboard in Chrome, or in the default browser if Chrome isn't found. Ctrl+C stops both, on Windows too |
| `npm test` | Runs `scripts/test.mjs`: Vitest, pytest and Playwright Test in turn, all three even when one fails. It prints PASS or FAIL for each and exits 1 if any failed. A test left with `.only` fails the run. On a Mac it keeps the computer awake until the run ends |
| `npm run test:unit`, `test:backend`, `test:e2e` | One suite each |
| `npm run check` | Runs `scripts/check.mjs`: Prettier, ESLint, ruff format, ruff check, tsc, ty, gitleaks and `npm test` in turn, all of them even when one fails. It prints PASS or FAIL for each and exits 1 if any failed. Needs gitleaks installed |
| `npm run check:quick` | The same checks without the end-to-end tests |
| `npm run format` | Formats the frontend with Prettier and the backend with ruff |
| `npm run seed` | `uv run python -m backend.cli seed`: asks for `yes`, then replaces everything with fresh sample data in one transaction |
| `npm run clear` | `uv run python -m backend.cli clear`: asks for `yes`, then deletes everything in one transaction |

### Settings

| Environment variable | Default | What it does |
|---|---|---|
| `ACCOUNTABLE_DB` | `data/accountable.db` | The database file. The tests set it to a file in a temporary folder |
| `ACCOUNTABLE_TEST_MODE` | Off | `1` adds the test-only reset route |
| `ACCOUNTABLE_API_PORT`, `ACCOUNTABLE_WEB_PORT` | 8000, 5173 | The backend's and Vite's ports, so the tests can run beside a running app |
| `BROWSER` | Chrome when it's found | The browser `npm run dev` opens. A value already set, such as `none`, is left alone |

### Libraries

Popular, well-supported libraries, as `TECH_STACK.md` asks.

| Need | Library |
|---|---|
| Routing | React Router 8 |
| Fetching and caching data, instant updates | TanStack Query 5 |
| Tables (sorting, filtering, paging) | TanStack Table 9 |
| Charts | Recharts 3. The drawing is hidden from screen readers, and each chart's name, summary and table carry its figures (A11Y-8) |
| Drag and drop with keyboard support | dnd-kit (`@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`) |
| Dialogs, menus, popovers, checkboxes, toasts | Radix UI (`radix-ui`) |
| Searchable pickers | Downshift's `useCombobox`, since Radix has no combobox |
| The calendar in date fields | react-day-picker |
| Forms and validation | React Hook Form |
| Date formatting | date-fns (`d MMM yyyy`; `Intl` in Chrome writes "Sept" for September). Plain dates are read with `parseISO`, as local dates, so they don't shift a day west of UTC |
| Icons | Lucide (`lucide-react`) |
| Fonts, served locally | Fontsource: `@fontsource-variable/instrument-sans`, `@fontsource/instrument-serif`, `@fontsource-variable/jetbrains-mono` |
| Backend | FastAPI, Pydantic, SQLAlchemy Core, Uvicorn |
| Checks | lefthook; Prettier; ESLint with typescript-eslint, react-hooks and jsx-a11y; ruff; ty; gitleaks |
| Tests | Vitest with Testing Library, jsdom and V8 coverage; pytest with pytest-cov, `time-machine` (fixed dates and time zones) and `httpx2` (for FastAPI's TestClient); Playwright Test with `@axe-core/playwright` |

Styling is plain CSS: design tokens as CSS custom properties in one file, with a light and a dark value for each, and a CSS module per component. No CSS framework.

## Data model

SQLite through SQLAlchemy Core. The tables are created when the backend starts, if they don't exist yet. Every connection switches on foreign keys (`PRAGMA foreign_keys = ON`), since SQLite leaves them off by default and the delete rules depend on them, and uses a 5-second busy timeout and WAL journaling. Times are stored in UTC and shown in the computer's local time. Plain dates (close dates and follow-up dates) are stored as `YYYY-MM-DD`. Ids count up from 1 and are never reused.

**organizations**: `id`, `name` (not null), `website`, `industry`, `notes`, `created_at`, `updated_at`

**contacts**: `id`, `name` (not null), `email`, `phone`, `job_title`, `organization_id` (references organizations, **set null** on delete), `status` (`lead` | `qualified` | `customer`, default `lead`), `created_at`, `updated_at`

**deals**: `id`, `name` (not null), `organization_id` (**set null**), `contact_id` (**set null**), `stage` (not null, one of the six), `value` (integer dollars, not null, 0 or more), `probability` (integer 0 to 100, not null), `close_date` (date), `position` (integer, the card's place in its column), `created_at`, `updated_at`

**activities**: `id`, `type` (`note` | `call` | `email`), `contact_id` (**cascade**), `deal_id` (**cascade**), `description` (not null), `occurred_at` (not null), `follow_up_date` (date), `done` (boolean, default false), `created_at`, `updated_at`. Check constraints make exactly one of `contact_id` and `deal_id` set, and allow `done` only with a follow-up date.

**stage_changes**: `id`, `deal_id` (**cascade**), `from_stage`, `to_stage`, `changed_at`

**contact_events**: `id`, `contact_id` (**cascade**), `kind` (`became_customer`), `deal_id` (**set null**), `deal_name` (a copy, so the entry still reads correctly if the deal is deleted), `occurred_at`

Check constraints also hold the allowed statuses, stages and activity types, a value of 0 or more and a probability from 0 to 100. Indexes on every foreign key, on `deals(stage, position)` and on `activities(follow_up_date)`.

**Card order.** `position` numbers the cards in each column from 0 at the top. A move names the target stage and the place in that column, clamped to the column's length. The backend takes the card out of its old column, puts it in at that place and renumbers both columns, all in one transaction. A new deal goes in at position 0, and deleting a deal renumbers its column. With a few hundred deals that's instant. The frontend's `applyMove` follows the same rule, so the instant update matches what the server saves.

## API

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

## Screens

### The frame

- **A top bar**: a `--panel` panel (white, or black in dark mode) with 16-pixel corners and no outline, 16 pixels in from the top and sides of the window. It stays in view when the page scrolls. It holds:
  - On the left, the wordmark "Accountable", with a small Sea Green dot ringed in `--ink` as its mark: Midnight in light mode, Sea Mist in dark mode.
  - In the middle, the five sections in this order, each with its icon: Dashboard, Organizations, Contacts, Deals, Pipeline. The current section is an `--inverse` pill with `--on-inverse`, bold text (Midnight with white in light mode, Sea Mist with Midnight in dark mode), so it's marked by more than color alone.
  - On the right, the mode toggle (MODE-1) and a "New deal" button.

  A top bar leaves the full width of the window for the pipeline.
- Under the bar, the table and record pages have a header with the title on the left and the page's own main action on the right ("New contact"). The dashboard and the pipeline use the "New deal" button in the top bar.
- The page background is `--page`, with 24 pixels of margin. Content sits in `--panel` panels, rounded and with no outline.
- The browser tab shows the same dot as a favicon, in both modes, and each page's title, such as "Deals · Accountable".

### Routes

| Path | Screen |
|---|---|
| `/` | Dashboard |
| `/organizations`, `/organizations/:id` | Organizations table, one organization |
| `/contacts`, `/contacts/:id` | Contacts table (with `?status=`), one contact |
| `/deals`, `/deals/:id` | Deals table, one deal |
| `/pipeline` | Pipeline board |
| Anything else | "This page doesn't exist." (UI-7) |

### Dashboard

As in the chosen mockup, `docs/mockups/d-chosen.html`, on a 12-column grid with 24-pixel gaps:

1. **The headline panel**, across the full width:
   - **Left**, a 300-pixel column with the greeting in Instrument Serif ("Good morning", following the time of day) and today's date ("Sunday, 15 Nov 2026"). Below them, the four figures (DASH-2) are stacked one under another. Each figure has a label, a 30-pixel JetBrains Mono number and a line of detail. There are no separate figure tiles.
   - **Right**, the revenue line chart, with its title on the left and the 12-month total on the right above it.
2. **Under the headline panel**, three panels side by side:
   - The funnel, 5 columns wide.
   - The won and lost bar chart, 4 columns wide.
   - The follow-ups, 3 columns wide. This panel runs down the right beside both rows and scrolls inside itself when there are more follow-ups than fit.
3. **Recent activity**, 9 columns wide, under the funnel and the bar chart.

Chart and list details:

- **Both charts** take every color from the tokens, with axis text in `--ink-muted` and grid lines in `--rule`, so they follow the mode. Their tooltips are Midnight panels with Sea Mist text in both modes.
- **Line chart**:
  - A line in `--sea-green-text`, with a flat, see-through Sea Green fill under it (light on white, dark on black) and a Sea Green dot for each month, ringed in the panel's color.
  - The y axis is in dollars ($48K). The x axis shows short month names, with the year under January and under the first month.
  - The highest month and the latest month are labelled with their totals.
  - The tooltip reads "October 2026: $36,000 from 2 deals won".
- **Bar chart**:
  - Paired bars for each month: Won in Sea Green and Lost in `--slate`, in both modes.
  - The legend sits at the top right of the panel.
  - If the chart is too narrow to label every month, it labels every other month, counting back from the current one.
- **Funnel**: in steps, with one row per stage from New to Won, drawn in HTML and CSS. Each row has, from left to right:
  - The stage name, with its number of deals under it.
  - A bar in the stage's color, growing from the left. The longest bar takes 70% of its track, so every value fits after its bar. Each value is written just past the end of its bar and never on the color, since Midnight text on Cerulean or Raspberry fails AA.
  - The share that carried on from the stage before ("93% carried on").
- **Follow-ups**: grouped as in DASH-6, with the Overdue heading in the alert color. Each one has:
  - A date block on the left: the day in JetBrains Mono, with the short month under it. The block is `--raspberry-strong` with white text when overdue, `--inverse` with `--on-inverse` text for today, and `--page` otherwise.
  - The description, the contact or deal as a link, and how late it is when overdue.
  - The "Mark done" checkbox on the right.
- **Recent activity**: a timeline in two columns of five entries. Each entry has:
  - A round icon: Sea Green with a Midnight arrow for a stage change, in both modes, or a `--page` circle with the type's icon for an activity.
  - Its date and time in muted text, then the description, then the contact or deal as a link.

  A short line joins the icons down each column.

### Tables

- A toolbar above the table holds the search box (with a magnifying glass icon and a "Search contacts" label) and, on Contacts, the status filter as a row of toggle buttons with counts.
- Numbers and money are right-aligned in JetBrains Mono. Text columns are left-aligned. Rows are separated by a faint rule (`--rule`), and the row under the pointer or with focus is tinted.
- The Edit (pencil) and Delete (trash) buttons sit at the end of each row, always visible, with tooltips and names that include the record.
- Paging sits under the table: "26–50 of 132", Previous and Next.

### Record pages

- A header panel with the record's name, its badges (status, stage, late), its key facts as a row of label and value pairs, and the Edit and Delete buttons.
- On contact and deal pages the main column has the "Log activity" form at the top of the timeline. A side column lists the linked records: a contact's deals, or a deal's organization and contact.
- On the organization page, the contacts and the deals are two panels side by side.

### Timeline

- A vertical list with a small round icon for each entry: a sticky note, phone or envelope for activities, an arrow for a stage change, and a check for "Became a customer".
- Each entry shows the date and time on its first line in muted ink, then the description. On a contact's timeline, entries from a deal carry a "Deal: Acme renewal" link.
- A follow-up shows as a chip: "Follow up 18 Nov 2026" with a checkbox. Overdue chips use the alert style.
- Edit turns the entry into its form in place, with Save and Cancel.

### Pipeline

The board uses mockup A's lanes inside mockup B's frame, as in `d-chosen.html`.

- **Header**: the title "Pipeline", then the open deals' number, total value and expected revenue in a row. Under them, a bar shows the open value split by stage, New to Negotiation, in the stage colors with 2-pixel gaps between the parts. "New deal" is in the top bar.
- **Lanes**: one per stage, 12 pixels apart, filling the rest of the window and stopping 24 pixels above its bottom edge. Each lane is a grey panel (`--lane`) with 16-pixel corners and no outline. Muted text on a lane uses `--ink-muted-on-lane`.
- **Lane heading**:
  - A dot in the stage's color. Lost's Sea Mist dot has a slate ring so it shows against the grey.
  - The stage name and the count in JetBrains Mono, with an "Add deal to Proposal" button (a plus icon) on the right.
  - The total value in JetBrains Mono, with "$80,960 expected" under it.

  The heading stays put while the cards scroll under it.
- **Cards**: `--panel` (white, or black in dark mode), with 12-pixel corners, 8 pixels apart inside the lane, and no shadow. From top to bottom:
  - The deal's name in bold, with the menu button (three dots) at the top right.
  - The organization, or "No organization", in muted ink.
  - The value and the probability in JetBrains Mono.
  - The close date, with the Late badge beside it when the deal is late.
- **Card menu**: a `--raised` panel with a soft shadow, 6 pixels below its button and hanging past the card's right edge, and kept 24 pixels from the window's edge. It starts with "Move to" in muted text, then lists the other five stages, each with its color dot (Lost's with the slate ring). A divider separates them from "Open deal". The highlighted item shows the focus ring, so keyboard users can see it.
- **Dragging**: the card lifts with a soft shadow and a gap opens where it will land. The lane under it is tinted with its stage's color. While the pointer is off the board, no lane is tinted and the gap is back in the card's own place.

### Forms

- New and Edit open in a `--raised` dialog, 520 pixels wide, with labels above their fields and required fields marked "Required". Save is the primary button and Cancel the secondary one. The dialog opens with focus in its first field.
- The deal form updates the probability, and the close date for Won and Lost, when the stage changes (STAGE-3). It shows the expected revenue as the value and probability change.
- An edit sends only the fields that changed. After a change of stage, it also sends the probability and close date the form shows, so a value set back to the saved one is kept rather than replaced by the new stage's default.
- The organization and contact pickers are searchable comboboxes with a "None" option. The industry field suggests the industries already in use through a native `<datalist>`.
- A date field is a button showing the date as "14 Nov 2026" that opens a calendar in a popover, with focus on the chosen day or today, and "Clear date" for optional dates. The calendar's day buttons read like "Sunday, 1 Nov 2026". A time is a 24-hour `HH:MM` text field, since Chrome's own time input can be 12-hour.
- An error from the server shows under its field, marks the field invalid and describes it for screen readers, and the first one takes focus (UI-5). The activity type's choices are a radio group, so an error marks them as a whole.

## Visual design

### Fonts

All three fonts are bundled through Fontsource, so they work offline.

- **Instrument Sans** for headings and body text.
- **JetBrains Mono** for money, percentages, counts and other figures, with tabular numbers so columns line up.
- **Instrument Serif** for accents only: the dashboard greeting, and nowhere else.

| Use | Size and weight |
|---|---|
| Page title (h1) | 28px, 600 |
| Panel title (h2) | 18px, 600 |
| Body and table text | 14px, 400, line height 1.5 |
| Small text (meta, chart axes) | 13px; nothing smaller |
| Dashboard figures | 30px JetBrains Mono, 500 |
| Dashboard greeting | 38px Instrument Serif |

### Colors

Every color is a token in `frontend/src/styles/tokens.css`, with a value for each mode, and components and charts use only the tokens. Light mode uses the brand colors, plus darker shades that pass WCAG AA, checked against white and the page background. Dark mode uses the brand's dark surfaces, a `#04232E` page with black panels and cards, and lighter shades for text, checked against black, the page, the lane and Midnight. Where a ratio below is given for dark mode, it's the lowest of those.

**Surfaces and ink**

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--page` | `#F0F4F5` | `#04232E` | Page background |
| `--panel` | `#FFFFFF` | `#000000` | Panels, cards, the top bar, and the inside of fields and checkboxes |
| `--raised` | `#FFFFFF` | `#073B4C` Midnight | Things that float: dialogs, menus, the calendar and the pickers' lists |
| `--lane` | `#E6EDEF` | `#0A2D39` | Pipeline lanes, hover backgrounds |
| `--rule` | `#E3EAEC` | `#1A2E35` | Faint dividers inside panels |
| `--ink` | `#073B4C` Midnight | `#CDD8DB` Sea Mist | All main text (light 12.1:1 on white, dark 8.3:1) |
| `--ink-muted` | `#52707A` | `#93A9B0` | Secondary text, labels, meta (light 5.3:1 on white and 4.8:1 on the page, dark 4.9:1) |
| `--ink-muted-on-lane` | `#49656F` | `#96ABB2` | Muted text on the pipeline's lanes (light 5.25:1, where `--ink-muted` is 4.48:1, dark 6.1:1), and still 4.5:1 on a lane tinted under a dragged card |
| `--midnight` | `#073B4C` | `#073B4C` | Text and icons on bright fills, such as Sea Green and Sea Mist (6.4:1 or more), and the background of tooltips and messages |
| `--inverse` | `#073B4C` Midnight | `#CDD8DB` Sea Mist | Fills that stand out from the panels: the current section, the chosen status filter and activity type, today's follow-up date and the skip link |
| `--on-inverse` | `#FFFFFF` | `#073B4C` | Text on `--inverse` (light 12.1:1, dark 8.3:1) |
| `--on-inverse-muted` | `#CDD8DB` | `#2E5563` | Counts on the chosen status filter (light 8.3:1, dark 5.6:1) |
| `--field-border` | `#7A9199` | `#7A9199` | Form field outlines (light 3.3:1 on white, dark 3.6:1) |
| `--slate` | `#7A9199` | `#7A9199` | Lost in charts, and the ring on Lost's dot |
| `--focus` | `#118AB2` Cerulean | `#06D6A0` Sea Green | The focus ring (light 4.0:1 on white, dark 6.4:1) |

**Brand colors** are the same in both modes, for fills, dots and charts:

| Token | Value | Used for |
|---|---|---|
| `--sea-green` | `#06D6A0` | Primary buttons (Midnight text, 6.4:1), Won, chart fills |
| `--marigold` | `#FFC145` | Qualified, chart fills |
| `--coral` | `#F78C6B` | Proposal, chart fills |
| `--cerulean` | `#118AB2` | New, chart fills |
| `--raspberry` | `#EF476F` | Negotiation, chart fills |
| `--sea-mist` | `#CDD8DB` | Lost |

**Text shades** carry a brand color as text. They're darker than the brand color in light mode and lighter, or the brand color itself, in dark mode:

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--sea-green-text` | `#037D5D` (5.1:1) | `#06D6A0` (6.4:1) | Sea Green as text, and the revenue line |
| `--marigold-text` | `#946300` (5.2:1) | `#FFC145` (7.5:1) | Marigold as text |
| `--coral-text` | `#CB380B` (5.1:1) | `#F78C6B` (5.1:1) | Coral as text |
| `--cerulean-text` | `#0F7698` (5.2:1) | `#5CBDE0` (5.6:1) | Cerulean as text, and links |
| `--raspberry-text` | `#D91342` (5.1:1) | `#FF8AA5` (5.4:1) | Alert text, such as the Overdue heading and form errors, and the outline of a field with an error |

**Strong fills** carry white text or a white tick, and are the same in both modes:

| Token | Value | Used for |
|---|---|---|
| `--sea-green-strong` | `#037D5D` | Ticked checkboxes (5.1:1) |
| `--cerulean-strong` | `#0F7698` | The chosen day in the calendar (5.2:1) |
| `--raspberry-strong` | `#D91342` | Late and Overdue badges, the overdue date block and Delete buttons (5.1:1) |
| `--on-strong` | `#FFFFFF` | The white text and ticks on the strong fills |

**Tints** are for badge backgrounds and hover states. In light mode each is about 15% of its color on white, and Midnight text on any of them is above 9.9:1. In dark mode each is about 20% of its color on black (30% for Cerulean, which is darker), and Sea Mist text on any of them is above 10:1.

| Token | Light | Dark |
|---|---|---|
| `--sea-green-tint` | `#DAF9F1` | `#012F23` |
| `--marigold-tint` | `#FFF6E3` | `#33270E` |
| `--coral-tint` | `#FEEEE9` | `#311C15` |
| `--cerulean-tint` | `#DBEDF3` | `#052935` |
| `--raspberry-tint` | `#FDE3E9` | `#351018` |
| `--sea-mist-tint` | `#CDD8DB` | `#34494F` |

`--sea-mist-tint` is the fill of Lost badges and secondary buttons. In light mode it's Sea Mist itself (8.3:1 with Midnight), since a 15% tint of Sea Mist is almost white. In dark mode it's a grey that shows on black and on Midnight (6.5:1 with Sea Mist).

**Shadows and dimming**: `--shadow-float` (menus, dialogs, tooltips and messages) and `--shadow-lift` (a card being dragged) are soft Midnight shadows in light mode and deeper black ones in dark mode. `--overlay`, the dimming behind a dialog, is Midnight at 36% in light mode and black at 60% in dark mode.

**Stage colors**, used for lane dots, badges, the funnel and the pipeline's value bar:

| New | Qualified | Proposal | Negotiation | Won | Lost |
|---|---|---|---|---|---|
| Cerulean | Marigold | Coral | Raspberry | Sea Green | Sea Mist |

The open stages warm up from cool blue to hot pink as a deal gets closer, Won takes the primary Sea Green, and Lost is the neutral.

**Contact status colors**: Lead in Cerulean, Qualified in Marigold and Customer in Sea Green, matching the stages they line up with.

### Shapes and components

- **Radius**: 16px for panels, lanes and the top bar, 12px for cards and menus, 8px for buttons and fields, and full pills for badges and the current section in the top bar.
- **Spacing** on a 4px scale. Panels have 24px of padding.
- **Panels and cards** have no outline and no shadow. Shadows are only for things that float above the page: menus, dialogs and a card being dragged. These sit on `--raised`, which in dark mode is Midnight, a step lighter than the page, since a shadow barely shows on a dark page.
- **Buttons** are 36px tall:
  - Primary: Sea Green with Midnight text, in both modes.
  - Secondary: `--sea-mist-tint` with `--ink` text: Sea Mist with Midnight in light mode, and grey with Sea Mist in dark mode.
  - Danger: `--raspberry-strong` with white text, in both modes.
  - Icon buttons are 32px square and show a tint on hover.
- **Checkboxes** are 20px everywhere. A ticked one is `--sea-green-strong` with a white tick.
- **Badges** have a tint background, `--ink` text and a dot in the full color, such as "● Proposal". The Late and Overdue badges are solid `--raspberry-strong` with white text and a clock icon, in both modes, so they stand out from the stage colors.
- **Links** are `--cerulean-text`, underlined on hover and on focus.
- **Focus ring**: a 2px `--focus` outline, 2px away from the element. That's Cerulean in light mode (4.0:1 on white), and Sea Green where the background is dark: on tooltips and messages, and everywhere in dark mode.
- **Messages** (toasts) appear at the bottom right as a Midnight panel with Sea Mist text, in both modes, and are announced to screen readers.
- No gradients, no outline down one edge of a panel, and no line across the top of the page.

### Light and dark mode

- **The toggle** sits in the top bar, between the sections and "New deal". It's a 32px icon button in the usual icon button style, with Lucide's `Moon` in light mode and `Sun` in dark mode, and its name and tooltip say which mode it switches to (MODE-1).
- **How it switches**: `tokens.css` holds the light values on `:root` and the dark values under `:root[data-theme="dark"]`. The toggle sets `data-theme` on the `<html>` element, and `color-scheme` follows it, so Chrome draws its own parts, such as scrollbars, in the same mode. Colors change in one step, with no transition.
- **How it's remembered**: in the browser's `localStorage`, under `accountable-theme`, as `light` or `dark`. A small script in `index.html` reads it and sets `data-theme` before the page is drawn, and `index.html` links `tokens.css` and `global.css` itself rather than leaving them to the app's code, so the first frame Chrome draws is already in the chosen mode and a dark page never shows white first (MODE-3). Any other value means light mode.
- **Charts**: the charts give Recharts references to the tokens, such as `var(--slate)`, rather than color values, so they change with the mode without drawing again.
- Dark mode has the same layout, sizes, fonts and shapes as light mode. Only the colors change.

### Motion

Movement lasts 150 to 200ms, for hover, opening dialogs, lifting a card and the gap opening under it. Switching mode has no movement. There's no movement at all when reduced motion is on.

## Sample data

Created by `backend/sample_data.py` from a fixed random seed, so it's the same every time on the same day. Its dates are counted back and forward from the day it's loaded, so it always looks current.

- **12 organizations** across software, manufacturing, healthcare, retail, logistics, financial services, education and hospitality, with made-up names, websites on `.example` addresses, and notes on about half.
- **36 contacts**: 14 leads, 10 qualified and 12 customers. Two belong to no organization. Emails use `.example` addresses and phones use the 555-01xx range, so none of it is real.
- **40 deals**:
  - 21 open: 6 New, 6 Qualified, 5 Proposal and 4 Negotiation. They're due to close over the next four months, and 4 of them are already late.
  - 13 won over the past 12 months, including two this month, with close dates between the 1st and today so they stay in this month on any day.
  - 6 lost.
  - Values run from $2,000 to $120,000. One open deal has no main contact, and two deals have a probability set by hand.
- **Stage history** for every deal, in date order and leading to its current stage. Every won deal's main contact is a customer, with a matching "Became a customer" entry.
- **About 120 activities** over the past six months, with 12 open follow-ups (3 overdue, 2 due today and 7 in the next three weeks) and a handful already done.

A **large set** (300 organizations, 300 contacts, 300 deals and 2,000 activities) exists for the speed tests, loaded only through the test-only reset route.

## Testing

`npm test` runs all three suites and fails if any test fails, or if the unit tests cover less than 80% of the frontend or of the backend. Every source file counts, whether or not a test loads it: statements, branches, functions and lines each for the frontend, and lines and branches together for the backend.

- **Vitest** for the frontend's components, with only `fetch` replaced: what each page, form and dialog shows, what it sends and what it does when the server refuses. And for its logic: money and date formatting (in the Los Angeles and Auckland time zones too), the pipeline's totals and `applyMove`, where a drop lands, the late and overdue rules, the delete message wording, table sorting and search, the API client's errors and the forms' server errors. A token test reads `tokens.css` and checks that every color matches the Colors tables in this spec, in both modes, that each text color meets A11Y-3 against the backgrounds it's used on, and that no other source file writes a color of its own. The mode toggle is tested for what it shows and what it stores. A Vitest test also type-checks the frontend and the end-to-end tests with `tsc`, which rules out unused imports, variables and parameters.
- **pytest** for the backend: each endpoint, the STAGE rules on every route, the delete rules and counts, the timelines, every dashboard figure against data built for the test, the sample data's promises for several "todays", and the seed and clear commands with and without `yes`. Every route that changes data is listed in one place, and each is checked to commit before it replies, to refuse a foreign `Host` and to refuse a body another site could send. Saves at the same time are checked to wait for each other. Checks on the code and docs: no backend module imports what it doesn't use, every requirement ID in this spec is traced in a plan, and every `npx` tool in `.mcp.json` names an exact version. Each test gets a fresh database.
- **Playwright Test** in Chrome (`channel: "chrome"`), for every section and action as a salesperson would use them, including the keyboard-only routes. The tests start their own backend and frontend on ports 8100 and 5273, with their own database in the system's temp folder, deleted at the start of each run. Before each test, the reset route loads the sample, empty or large data. Tests run one at a time. Every page and open dialog is checked with axe for WCAG 2.1 A and AA problems, and a test fails on any unexpected error in the browser's console or any request that leaves 127.0.0.1. Each test starts in light mode, with nothing stored. One test switches to dark mode and back and checks that the choice survives a reload. Another switches to dark mode, then visits every page and opens a form dialog, a delete dialog, a card menu, the calendar and a message, and checks each with axe. The startup test runs `scripts/dev.mjs` on ports 8200 and 5373. Per-test traces are off; `npx playwright test --trace on` records them.

## Checks

`npm run check` runs each of these and fails if any of them fails. `npm run check:quick` leaves out the end-to-end tests.

- **Formatting:** Prettier for `frontend/` and ruff format for `backend/`, both with lines of up to 120 characters.
- **Linting:** ESLint for `frontend/`, with the recommended rules of ESLint, typescript-eslint, react-hooks and jsx-a11y; a warning fails. ruff check for `backend/`, with its default rules. Cyclomatic complexity is at most 15 per function in both (ESLint's `complexity`, ruff's C901).
- **Types:** tsc for `frontend/` and ty for `backend/`. The frontend is built and checked with TypeScript 7. TypeScript 6 is installed at the repo root for typescript-eslint, which can't use 7 yet.
- **Secrets:** gitleaks twice. Over the git history, with its default rules, so a `.env` that has ever been committed is found. And over the files on disk, where the git-ignored `.env` is allowed (`.gitleaks-dir.toml`).
- **Tests:** `npm test`, above.

No rule is switched off, for the whole repo or for a line.

Hooks run some of them by themselves:

- **Before each commit**, lefthook formats the staged files and stages the result, then runs ESLint and ruff check on them, tsc and ty over everything, and gitleaks on what's staged. No tests, so it takes a few seconds. `npm install` sets it up.
- **When Claude Code finishes a turn**, `npm run check:quick` runs. If it fails, the turn goes on once with the failed checks' output, and then may end whatever the result.
- **When Claude Code is about to edit `.env`**, with a file tool or a shell command that names it, the edit is blocked. A command that hides the name isn't seen.
- **When the reviewer subagent runs a shell command**, the command is blocked unless every part of it only reads (Subagents, below).

**On each push to any branch**, GitHub Actions runs the `check` job in `.github/workflows/ci.yml`. It runs both gitleaks scans first, over the whole history, so a leaked secret fails the run before anything else is installed. Then it installs Node.js 26, the latest uv and the npm packages, and runs `npm run check:quick`. It leaves out the end-to-end tests, which took 5.6 of the 9 minutes of a full run on GitHub's runner, so `npm run check` on a developer's computer is the only place they run, and it has to pass before each merge. The workflow uses no secrets, and its token can only read the repo.

## Subagents

Two Claude Code subagents, in `.claude/agents/`. Both run on Sonnet, and neither changes code.

- **reviewer** reviews a branch, a commit or a range against `docs/REVIEW.md` and reports its findings by severity: Important, then at most five nits. It has Read, Grep, Glob and a shell. Its own hook, `.claude/hooks/read-only-bash.mjs`, lets a shell command through only if every part of it reads, such as `git diff`, `git log`, `git show` or `grep`, and refuses one that writes to a file, runs a command inside another or names `.env`. It can't run the app, so it lists the steps to try in Chrome for the main session.
- **ui-check** opens the running app through the Playwright MCP server at 1280 by 800 pixels, takes a screenshot of each page in light and dark mode, and checks it against the `brand` skill and this spec. It reports what's broken, off-brand or different from the spec. Its screenshots go in `.playwright-mcp/`, which git ignores. It has only Read, Grep, Glob and the browser tools. It doesn't save, delete or drag anything, since the app it looks at uses the real database.

## Mockups

`docs/mockups/d-chosen.html` is the reference for the look of the dashboard and the pipeline, with `d-chosen-dashboard.png` and `d-chosen-pipeline.png` as its screenshots. Open it in a browser and add `#pipeline` to the address to see its board. `tokens.css` and `shared.js` hold the mockups' shared colors and sample figures. The mockups are light mode only. Dark mode has the same layout, with the dark values from the Colors table.

The other three were the options it was chosen from, kept as a record:

| Mockup | Frame | Dashboard | Pipeline |
|---|---|---|---|
| `a-sidebar.html` | Midnight sidebar with labels | Figures in four tiles, then panels on a grid. The funnel's bars are centered | Grey lanes. One card shows the keyboard focus ring |
| `b-top-bar.html` | White top bar | The figures and the revenue chart share one large panel. The funnel's bars grow from the left in steps | Cards straight on the page, with a bar of open value by stage above the board. One card's "Move to" menu is open |
| `c-midnight.html` | Midnight icon rail | A Midnight panel holds the figures and the revenue chart. The funnel is drawn as a funnel | Lanes tinted by stage, with a probability meter on each card. One card is mid-drag, with the gap where it will land |
| `d-chosen.html` | White top bar, from B | B's dashboard | A's grey lanes and cards, under B's header with the bar of open value by stage |

---

# Part 3: Decisions and limits

The decisions behind the design, and the limits they leave for later changes.

## Color and charts

1. **Colors that carry text.** The brand's white text on Cerulean (3.96:1) and on Raspberry (3.62:1) falls short of WCAG AA's 4.5:1, and Sea Green, Marigold and Coral as text on white are under 2.4:1. The brand colors stay as they are for fills, dots and charts. Wherever a color carries text, a text shade from the Colors table is used instead (`--sea-green-text`, `--marigold-text`, `--coral-text`, `--cerulean-text`, `--raspberry-text`): darker in light mode, lighter in dark mode. A fill that carries white text uses a strong shade (`--sea-green-strong`, `--cerulean-strong`, `--raspberry-strong`), the same in both modes.
2. **Stage colors.** There are six stages and five brand colors, and Raspberry is also the alert color. Negotiation shares Raspberry's hue with the Late badge, but the badge is solid `--raspberry-strong`, has a clock icon and says "Late", so the two can't be confused.
3. **Chart colors.** Sea Green, Marigold and Coral fills are under 3:1 against white. Every chart labels its figures in text and has a table behind it, so nothing depends on telling the colors apart.

## Behavior

4. **What the funnel measures:** the value of every deal that ever reached each stage (DASH-5), so the funnel narrows from New to Won. The open value sitting in each stage today is on the pipeline board. Over a year or two, "every deal" may need a time limit.
5. **The Won and Lost columns keep every closed deal.** That's fine at a few hundred deals. The columns may need a time limit after a year or two of use.
6. **The Won rule applies on every save at Won** (STAGE-6), including a deal added straight into Won and a won deal whose main contact is changed. Adding a deal doesn't record a stage change.
7. **Deal entries follow the deal.** A contact's timeline shows the deals where they're the main contact now. If the main contact changes, the deal's history moves to the new contact's timeline.
8. **Whole dollars.** Values have no cents. Invoices in a later ERP will need cents.
9. **24-hour times** on activities, such as 14 Nov 2026, 15:30.
10. **The speed targets** are the numbers in PERF.

## Running locally

11. **Fonts work offline.** The brand names Google Fonts, but the app must work without the internet, so the same fonts are bundled from npm through Fontsource.
12. **One command on first run.** `npm run dev` installs the npm packages itself. Node.js 24+ and uv have to be installed beforehand, and `docs/STATUS.md` says how. The first run needs the internet once.
13. **Chrome first.** The app opens in Chrome when it's installed, and in the default browser otherwise.
14. **Local hosts only.** The backend answers only `127.0.0.1` and `localhost`. Deploying it elsewhere will need that host name added.
15. **No database migrations yet.** Tables are created when the backend starts. Before real data goes in for good, a migration tool such as Alembic should be added, so later changes to the tables keep it.

## Testing

16. **Keyboard dragging was the riskiest part.** dnd-kit's keyboard dragging works from lane and place rather than screen position, and the card's "Move to" menu is the dependable keyboard route for changing stage. The tests cover both.
17. **The end-to-end tests run one at a time,** since they share one database, so a full `npm test` takes a few minutes. Running them in parallel would need a database and servers per worker.

## Dark mode

18. **Panels darker than the page.** The brand puts black panels on a `#04232E` page, the other way round from light mode. Things that float, such as dialogs, menus and the calendar, can't be black too, since they'd merge with the panels under them and a shadow barely shows on a dark page. So they sit on `--raised`, which is Midnight in dark mode and white in light mode.
19. **Tokens split by job.** In light mode `--ink` did three jobs: main text, text on bright fills, and dark fills such as the current section. In dark mode those need three different colors, so they're three tokens: `--ink`, `--midnight` and `--inverse`. In the same way, `--cerulean-strong` and `--raspberry-strong` were both text and fills, and the text now uses `--cerulean-text` and `--raspberry-text`. Every light value is the same as before, so light mode doesn't change (MODE-5). The one exception is `--ink-muted-on-lane`, one shade darker (`#49656F`, was `#4A6670`), since it fell just under 4.5:1 on a lane tinted under a dragged card.
20. **Remembered in the browser, not the database.** The mode is a display setting, it has to be known before the page is drawn so it doesn't flash, and nothing on the server needs it. So another browser, or one with its storage cleared, starts in light mode. Once there's sign-in, it could move to each person's settings.
21. **No following the computer's setting.** Accountable ignores `prefers-color-scheme`, so light mode stays the default whatever the computer is set to. A third choice, "Same as the computer", could be added later.
22. **Tooltips and messages stay Midnight.** They're already dark panels with Sea Mist text in light mode, which suits dark mode too, so they're the same in both.
