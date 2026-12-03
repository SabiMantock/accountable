# Organizations

The companies we do business with: their fields and their page. The summary and the index of area files are in `docs/spec.md`.

See also `records.md` for their table (TBL-7) and what deleting one does (DEL-2), and `data-and-api.md` for their database table and routes.

## Requirements

### Organization fields (DATA)

| Field | Rules |
|---|---|
| Name (required) | Up to 200 characters |
| Website | Optional, up to 2,000 characters. Must look like a web address and start with `http://` or `https://` once saved. If the user types `northwind.com`, it's saved as `https://northwind.com` |
| Industry | Optional free text, up to 200 characters. The field suggests the industries already in use |
| Notes | Optional, several lines, up to 5,000 characters |

### Organizations (ORG)

- **ORG-1** An organization's page shows its name, industry, website (opening in a new tab), notes and who added it (USER-4), with Edit and Delete buttons.
- **ORG-2** It lists the organization's contacts (name, status, job title, email) and its deals (name, stage, value, close date, late badge), with the number and total value of its open deals. Each one links to its page.
- **ORG-3** "New contact" and "New deal" buttons on the page open the form with this organization already filled in.
