# Activities and timelines

Notes, calls and emails logged on a contact or a deal, their follow-ups, and the timelines that show them. The summary and the index of area files are in `docs/spec.md`.

See also `dashboard.md` for the follow-ups list (DASH-6) and recent activity (DASH-7), `records.md` for what deleting one does (DEL-5), and `data-and-api.md` for their database tables and routes.

## Requirements

### Activity fields (DATA)

| Field | Rules |
|---|---|
| Type (required) | Note, Call or Email. Starts as Note |
| Relates to | The contact or the deal it was logged on, never both. Set by the page it's logged from |
| Description (required) | Up to 5,000 characters |
| When (required) | A date and time. Starts as now and can be in the past or the future |
| Follow-up date | Optional |
| Done | Only for an activity with a follow-up date. Starts as not done |

### Activities and timelines (ACT)

- **ACT-1** A contact's page and a deal's page each have a form to log an activity: type, description, when (starting as now) and an optional follow-up date.
- **ACT-2** A timeline lists entries newest first. Entries made at the same moment keep the order they happened in, so "Became a customer" sits above the "Moved from Negotiation to Won" that caused it. There are three kinds of entry:
  - An activity shows its type, when it happened, who logged it (USER-4), its description and, if it has one, its follow-up date with a "Done" checkbox, plus Edit and Delete buttons.
  - A stage change reads "Moved from Proposal to Negotiation", with when it happened.
  - "Became a customer" names the deal that was won. This entry appears on contact timelines only.
- **ACT-3** A contact's timeline also shows the activities and stage changes of every deal where they're the main contact, each labelled with the deal's name as a link. If a deal's main contact changes, those entries move to the new contact's timeline with it.
- **ACT-4** An activity can be edited in place, with the same fields as the log form. Deleting one asks first (DEL-1).
- **ACT-5** An activity with a follow-up date that isn't done is an **open follow-up**. It's overdue if its date is before today, due today, or upcoming. It can be marked done from the dashboard or from a timeline, and unmarked from a timeline. Removing the follow-up date from an activity removes the follow-up too.

## Design

### Timeline

- A vertical list with a small round icon for each entry: a sticky note, phone or envelope for activities, an arrow for a stage change, and a check for "Became a customer".
- Each entry shows the date and time on its first line in muted ink, followed for an activity by who logged it ("14 Nov 2026, 15:30 · Ana Ruiz"), then the description. On a contact's timeline, entries from a deal carry a "Deal: Acme renewal" link.
- A follow-up shows as a chip: "Follow up 18 Nov 2026" with a checkbox. Overdue chips use the alert style.
- Edit turns the entry into its form in place, with Save and Cancel.

## Decisions and limits

7\. **Deal entries follow the deal.** A contact's timeline shows the deals where they're the main contact now. If the main contact changes, the deal's history moves to the new contact's timeline.

9\. **24-hour times** on activities, such as 14 Nov 2026, 15:30.
