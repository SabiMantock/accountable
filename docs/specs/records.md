# Tables, record pages, forms and deleting

What organizations, contacts and deals have in common: the rule for every field, their tables, their pages, their forms and what deleting a record does. The summary and the index of area files are in `docs/spec.md`.

## Requirements

### Records and fields (DATA)

Required fields are marked. Every text field is trimmed, and a field left blank is stored as empty.

Each record's fields are in its own file: `organizations.md`, `contacts.md`, `deals.md` and `activities.md`.

Each organization, contact, deal and activity also records who added it and who last changed it (USER-3). Neither is a field in any form.

### Tables (TBL)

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

### Deleting (DEL)

- **DEL-1** Every delete asks first, in a dialog that names the record and says, with numbers, what happens to the records linked to it. Cancel has focus when the dialog opens. Nothing changes until the user chooses Delete.
- **DEL-2** Deleting an organization keeps its contacts and deals, which then show "No organization". Example: "Delete Northwind Traders? 3 contacts and 2 deals will be kept without an organization."
- **DEL-3** Deleting a contact keeps the deals where they were the main contact, which then show "No contact". It deletes the activities logged on the contact and their "Became a customer" entries. Activities logged on their deals stay with the deals. Example: "Delete Ana Ruiz? 2 deals will be kept without a contact. 5 activities logged on this contact will be deleted."
- **DEL-4** Deleting a deal deletes its activities and its stage changes. Its main contact stays a customer. Example: "Delete Acme renewal? 4 activities logged on this deal will be deleted."
- **DEL-5** Deleting an activity deletes only that activity. Example: "Delete this call from 14 Nov 2026?"
- **DEL-6** The wording handles one and none correctly: "1 contact will be kept without an organization", and "Nothing else is linked to it" when there's nothing.
- **DEL-7** Deleting a record from its own page goes back to its table afterwards.

## Design

### Tables

- A toolbar above the table holds the search box (with a magnifying glass icon and a "Search contacts" label) and, on Contacts, the status filter as a row of toggle buttons with counts.
- Numbers and money are right-aligned in JetBrains Mono. Text columns are left-aligned. Rows are separated by a faint rule (`--rule`), and the row under the pointer or with focus is tinted.
- The Edit (pencil) and Delete (trash) buttons sit at the end of each row, always visible, with tooltips and names that include the record.
- Paging sits under the table: "26–50 of 132", Previous and Next.

### Record pages

- A header panel with the record's name, its badges (status, stage, late), its key facts as a row of label and value pairs ending with "Added by" (USER-4), and the Edit and Delete buttons.
- On contact and deal pages the main column has the "Log activity" form at the top of the timeline. A side column lists the linked records: a contact's deals, or a deal's organization and contact.
- On the organization page, the contacts and the deals are two panels side by side.

### Forms

- New and Edit open in a `--raised` dialog, 520 pixels wide, with labels above their fields and required fields marked "Required". Save is the primary button and Cancel the secondary one. The dialog opens with focus in its first field.
- The deal form updates the probability, and the close date for Won and Lost, when the stage changes (STAGE-3). It shows the expected revenue as the value and probability change.
- An edit sends only the fields that changed. After a change of stage, it also sends the probability and close date the form shows, so a value set back to the saved one is kept rather than replaced by the new stage's default.
- The organization and contact pickers are searchable comboboxes with a "None" option. The industry field suggests the industries already in use through a native `<datalist>`.
- A date field is a button showing the date as "14 Nov 2026" that opens a calendar in a popover, with focus on the chosen day or today, and "Clear date" for optional dates. The calendar's day buttons read like "Sunday, 1 Nov 2026". A time is a 24-hour `HH:MM` text field, since Chrome's own time input can be 12-hour.
- An error from the server shows under its field, marks the field invalid and describes it for screen readers, and the first one takes focus (UI-5). The activity type's choices are a radio group, so an error marks them as a whole.
