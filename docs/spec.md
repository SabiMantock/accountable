# Spec: Accountable

This file and the area files in `docs/specs/` describe Accountable as it stands today: the problem it solves, how it behaves and how it looks. Together they're the spec, the authority on what the product does. A change that adds or alters behavior updates the area files it affects, and this file when the summary or the index changes, in the same branch, so the spec describes the product as it will be once the change is merged. The stack is in `docs/TECH_STACK.md`, the look follows the `brand` skill, and what has been built and checked is in `docs/STATUS.md`.

This file says what Accountable is for and who uses it, then lists the area files. Each area file has up to three parts, in this order: the requirements, each with an ID so plans and tests can refer to it; the design; and the decisions behind the design and the limits they leave. Each group of requirements, such as STAGE, sits whole in one file, and the decisions keep one numbering, 1 to 37, across the files.

---

# The product

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## What Accountable is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for a small team, shared on the web: a private Salesforce that does the everyday CRM essentials well. It should feel sharp, modern and professional, and be a pleasure to use.

## Who uses it

- A small sales team, each person signing in with their own email and password, all working every day on the same organizations, contacts and deals: up to a few hundred of each, plus their activities.
- Two other systems are involved: Render runs the team's Accountable on the web, and Supabase holds its data and signs people in. People are added in Supabase's dashboard.
- Developers run their own copy with `npm run dev`, with its own data and a built-in local user, and no Supabase.
- It's built and tested for Google Chrome, on laptop and desktop screens.

## Five sections and four kinds of record

- **Dashboard**, the landing page: how sales are going at a glance.
- **Organizations**: the companies we do business with.
- **Contacts**: the people we deal with, including leads and customers. A lead is a contact with the Lead status, so there's no separate list of leads.
- **Deals**: the potential sales, each with a stage, value and close date.
- **Pipeline**: the deals as cards on a board, one column per stage.

The four kinds of record are organizations, contacts, deals and activities. An activity is a note, call or email logged on a contact or a deal, with an optional follow-up date. Each record shows who added it. The area files say exactly how each one behaves.

Every page's top bar also has a search box that finds any organization, contact or deal by name, and a menu under your initials with the theme (Light, Dark or System), your name and Sign out. Signed out, every page shows the sign-in screen, and the first time someone signs in, Accountable asks their name.

## Not in Accountable yet

- Roles and permissions: everyone who can sign in can do everything.
- Signing up from Accountable, signing in with Google or a magic link, or resetting a password. People are added in Supabase.
- A history of changes. Each record keeps who added it and who last changed it, but not what changed, and stage changes and deletes don't record who made them.
- Seeing other people's changes live. They show when a page next loads its data.
- A layout for phones.
- AI features.
- Email, calendar or phone integrations.
- Currencies other than US dollars.
- Reports beyond the dashboard.
- Tags or custom fields.
- Changing the pipeline stages or their usual probabilities.
- Importing or exporting data, including moving a local copy's data into the team's Accountable.

---

# Area files

One file per product area, in `docs/specs/`. Read the ones a change touches.

| File | What it covers | Requirements | Decisions |
|---|---|---|---|
| [`organizations.md`](specs/organizations.md) | Organizations: their fields and their page | ORG | None |
| [`contacts.md`](specs/contacts.md) | Contacts: their fields, the status filter and their page | CON | None |
| [`deals.md`](specs/deals.md) | Deals: their fields, the stages and the rules for changing them, and a deal's page | STAGE, DEAL | 6, 8, 23 |
| [`activities.md`](specs/activities.md) | Activities, follow-ups and the timelines on contact and deal pages | ACT | 7, 9 |
| [`pipeline.md`](specs/pipeline.md) | The pipeline board, dragging cards and the order of cards in a column | PIPE | 5, 16 |
| [`dashboard.md`](specs/dashboard.md) | The dashboard's figures, charts and lists | DASH | 4 |
| [`users.md`](specs/users.md) | Signing in and out, the local sign-in, each person's name, the menu under your initials, and who added each record | AUTH, USER | 24 to 27 |
| [`search.md`](specs/search.md) | The search box in the top bar | SEARCH | 28, 29 |
| [`records.md`](specs/records.md) | What every record shares: the rule for every field, tables, record pages, forms and deleting | TBL, DEL | None |
| [`ui.md`](specs/ui.md) | The top bar, the routes, wording, error messages, keyboard use and accessibility | UI, A11Y | None |
| [`visual-design.md`](specs/visual-design.md) | Fonts, colors in both modes, shapes, motion and the mockups | None | 1 to 3 |
| [`light-and-dark-mode.md`](specs/light-and-dark-mode.md) | The theme choice (Light, Dark or System), how it's remembered and how the app switches | MODE | 18 to 22 |
| [`architecture.md`](specs/architecture.md) | Running the app locally, local mode, how the servers fit together, folders, commands, settings, libraries and sample data | RUN | 11 to 14, 30, 31 |
| [`deployment.md`](specs/deployment.md) | The team's Accountable on Render and Supabase: building, starting, migrating, settings and setting up | DEPLOY | 32 to 35 |
| [`data-and-api.md`](specs/data-and-api.md) | The database tables, the migrations and the API | None | 15, 36 |
| [`testing.md`](specs/testing.md) | Speed targets, the test suites, the checks and hooks, and the Claude Code subagents | PERF | 10, 17, 37 |

Each record's fields (DATA) are in its own file, and the rule every field follows is in `records.md`.
