# Search

The search box in the top bar, which finds any organization, contact or deal by its name. The summary and the index of area files are in `docs/spec.md`.

See also `ui.md` for the top bar, `records.md` for the search box on each table (TBL-2), and `data-and-api.md` for the search route.

## Requirements

### Search (SEARCH)

- **SEARCH-1** Every page with the top bar has a search box in it, named "Search organizations, contacts and deals" for screen readers.
- **SEARCH-2** It finds the organizations, contacts and deals whose name contains what's typed, anywhere in the name. It ignores case, accented capitals included, so "élise" finds "Élise", and it works the same on SQLite and Postgres. Spaces at either end are ignored, and every other character matches only itself, so "50%" finds only names that contain "50%".
- **SEARCH-3** Results appear under the box as the person types, from the first character, grouped as Organizations, Contacts and Deals, with up to 5 in each group. A group with more matches says how many in its heading ("Contacts, 5 of 12"), so the person knows to type more. A group with no matches is left out. In each group, names that start with what's typed come first, then the rest, each A to Z ignoring case.
- **SEARCH-4** Each result shows its name, with the matching part in bold, and one detail: an organization's industry (or nothing, if it has none), a contact's organization (or "No organization"), or a deal's stage and value.
- **SEARCH-5** Choosing a result opens its page, clears the box and closes the list.
- **SEARCH-6** With no matches at all, the list says "Nothing matches "acme"".
- **SEARCH-7** It works from the keyboard alone: the down and up arrows move through the results, across the groups, Enter opens the highlighted one, and Escape closes the list, then a second Escape clears the box. Screen readers hear how many results there are as they change.

## Design

- **The box**: 200 pixels wide, first in the group on the right of the top bar, before "New deal". It looks like the tables' search boxes, with a magnifying glass icon and the placeholder "Search".
- **The results**: a `--raised` panel, 400 pixels wide, with 12-pixel corners and a soft shadow, 6 pixels under the box, lined up with its left edge and kept 24 pixels from the window's edge. Each group starts with its heading in muted text. Each result is one line: the name in `--ink`, then its detail in `--ink-muted`. A line too long for the panel is cut short with an ellipsis at its end, so the detail goes before the name does. A deal's stage has its color dot, and its value is in JetBrains Mono. The highlighted result is tinted (`--lane`). The panel is never taller than the window below it, and scrolls inside itself if it has to.
- **Asking the server**: the box waits until 150ms after the last key, then asks `GET /api/search?q=`. It shows only the answer to the latest question, so a slow answer to an earlier one never replaces it. While the next answer loads, the list keeps showing the last one, as long as one of the two texts starts with the other, as when a letter is added or removed. Otherwise the list closes until the new answer comes.
- **What screen readers hear**: each result is named by its visible text, such as "Northwind Traders, Logistics" or "Depot cameras, Proposal · $36,000", and each group by its heading. A status line, hidden on screen, says "8 results", "Showing 15 of 23 results" or "Nothing matches "acme"" (SEARCH-7).
- **The combobox** is Downshift's `useCombobox`, as in the forms' pickers, so screen readers hear a combobox with a list of options.
- **The backend** reads the names of all three kinds of record and matches them in Python, comparing `casefold`ed text, then sorts each group and keeps the first 5 with the group's total.

## Decisions and limits

28. **Names only, matched in Python.** People look records up by name, and each table's own search box looks further (TBL-7). The backend matches in Python rather than in SQL: SQLite's `lower` and `LIKE` ignore case for A to Z only, while Postgres follows the database's own settings, so SQL wouldn't treat "Élise" the same on both, and `%` and `_` would need escaping. Reading every name takes a few milliseconds at a few hundred records of each kind. At tens of thousands it would move into SQL, with a stored lowercase copy of each name.
29. **Five of each kind.** Fifteen one-line results and their headings fit in a 1280 by 800 window, and a heading's count says when to type more.
