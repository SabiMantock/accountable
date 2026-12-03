# Contacts

The people we deal with, including leads and customers: their fields, the status filter and their page. The summary and the index of area files are in `docs/spec.md`.

See also `records.md` for their table (TBL-7) and what deleting one does (DEL-3), `activities.md` for their timeline (ACT-3), `deals.md` for how a contact becomes a customer (STAGE-6), and `data-and-api.md` for their database table and routes.

## Requirements

### Contact fields (DATA)

| Field | Rules |
|---|---|
| Name (required) | Up to 200 characters |
| Email | Optional, up to 200 characters. Must look like an email address (something@something.something) |
| Phone | Optional free text, up to 200 characters |
| Job title | Optional, up to 200 characters |
| Organization | Optional. Chosen from a searchable list of organizations |
| Status | Lead, Qualified or Customer. New contacts start as Lead |

### Contacts (CON)

- **CON-1** The contacts table has a status filter: All, Lead, Qualified and Customer, each showing its count. The filter works together with search, and each count follows the search, so it matches the rows the filter will show. The filter is kept in the page address (for example `/contacts?status=lead`).
- **CON-2** A contact's page shows their name, status, job title, organization (a link, or "No organization"), email (a mailto link), phone (a tel link) and who added them (USER-4), with Edit and Delete buttons.
- **CON-3** It lists the deals where they're the main contact, and shows their timeline (ACT-3) with a form to log an activity.
