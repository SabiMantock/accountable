# Dashboard

The landing page: how sales are going at a glance. The summary and the index of area files are in `docs/spec.md`.

See also `activities.md` for follow-ups (ACT-5), `deals.md` for late deals and expected revenue (STAGE-8, STAGE-9), `visual-design.md` for the chart colors, and `data-and-api.md` for its route.

## Requirements

### Dashboard (DASH)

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

## Design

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

## Decisions and limits

4. **What the funnel measures:** the value of every deal that ever reached each stage (DASH-5), so the funnel narrows from New to Won. The open value sitting in each stage today is on the pipeline board. Over a year or two, "every deal" may need a time limit.
