# Deals

The potential sales: their fields, the stages and the rules for changing them, and a deal's page. The summary and the index of area files are in `docs/spec.md`.

See also `pipeline.md` for the board, `records.md` for the deals table (TBL-7) and what deleting one does (DEL-4), `activities.md` for a deal's timeline, and `data-and-api.md` for its database tables and routes.

## Requirements

### Deal fields (DATA)

| Field | Rules |
|---|---|
| Name (required) | Up to 200 characters |
| Stage (required) | New, Qualified, Proposal, Negotiation, Won or Lost. Starts as New, or as the column's stage when it's added on the pipeline |
| Value (required) | Whole US dollars, from 0 to $9,007,199,254,740,991, the largest whole number a browser holds exactly. The field accepts `48000`, `48,000` and `$48,000` |
| Probability of close | A whole number from 0 to 100. Starts at the stage's usual probability |
| Close date | Optional. The expected close date while the deal is open, and the actual one once it's won or lost |
| Organization | Optional. Chosen from a searchable list of organizations |
| Main contact | Optional. Contacts at the chosen organization are listed first. If the user picks a contact while the organization is empty, the organization fills in with the contact's |

### Stages and deal rules (STAGE)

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
- **STAGE-10** "Today" is the date in the time zone of the computer the backend runs on, which `TZ` can set. On Render, `render.yaml` sets it to the team's time zone.

### Deals (DEAL)

- **DEAL-1** A deal's page shows its name, stage, late badge, value, probability of close, expected revenue, close date, organization, main contact and who added it (USER-4), with Edit and Delete buttons.
- **DEAL-2** The page has a stage control listing all six stages. Choosing one changes the stage under the STAGE-2 rules.
- **DEAL-3** It shows the deal's timeline with a form to log an activity.

## Decisions and limits

6\. **The Won rule applies on every save at Won** (STAGE-6), including a deal added straight into Won and a won deal whose main contact is changed. Adding a deal doesn't record a stage change.

8\. **Whole dollars.** Values have no cents. Invoices in a later ERP will need cents.

23\. **One "today" for the team.** Close dates set at Won and Lost, late deals, overdue follow-ups and the dashboard's months all depend on "today". Render's servers run on UTC, which would turn the date over at the wrong hour for most teams, so the service runs in the team's time zone. Someone working from another time zone sees the team's date. The edit form fills in the browser's own date (STAGE-3), which for them can differ near midnight.
