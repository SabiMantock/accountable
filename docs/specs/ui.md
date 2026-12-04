# Frame, wording and accessibility

What every page shares: the top bar, the routes, how dates, money, labels and errors read, and keyboard and screen reader access. The summary and the index of area files are in `docs/spec.md`.

See also `visual-design.md` for fonts, colors and shapes, `light-and-dark-mode.md` for the two modes, `users.md` for the sign-in screen and the menu under your initials, and `search.md` for the search box.

## Requirements

### Look and wording (UI)

- **UI-1** The look follows the `brand` skill and the Design sections of the spec, in light mode and in dark mode (MODE). Accountable is designed for laptop and desktop screens 1280 pixels wide or more.
- **UI-2** Dates read like 14 Nov 2026. A date with a time reads like 14 Nov 2026, 15:30, in 24-hour time.
- **UI-3** Money always shows its currency, in whole US dollars: $48,000. Chart axes can shorten it to $48K.
- **UI-4** Labels are short and plain, with no jargon and no exclamation marks. Buttons say what they do: "New deal", "Save", "Cancel", "Delete", "Log activity", "Mark done".
- **UI-5** Form errors appear under their field when the user saves ("Enter a name", "Enter a value of $0 or more"), and focus goes to the first field with an error. The same goes for an error the server finds. An error with no field of its own shows at the top of the form.
- **UI-6** If the backend can't be reached, a message says so in plain words. In local mode: "Accountable's server isn't responding. Check that `npm run dev` is still running, then try again." In the built app: "Accountable's server isn't responding. Check your internet connection, then try again." Any other server error reads like "Something went wrong on the server (500). Try again."
- **UI-7** A record that doesn't exist, for example one that was just deleted, shows "This deal doesn't exist. It may have been deleted." with a link back to its table. So does an address with an id no record can have, such as `/deals/abc` or `/deals/99999999999999999999`. An address that matches no screen shows "This page doesn't exist." with a link to the dashboard.

### Keyboard and accessibility (A11Y)

- **A11Y-1** Everything can be done with the keyboard alone, in a sensible tab order. On every page with the top bar, the first tab stop is a "Skip to main content" link.
- **A11Y-2** Every focusable element shows a clear focus ring when it's reached from the keyboard.
- **A11Y-3** Text meets WCAG AA contrast in light mode and in dark mode: 4.5:1 for body text and 3:1 for large text (24 pixels, or 19 pixels bold).
- **A11Y-4** Dialogs keep focus inside them, close with Escape and return focus to whatever opened them. Focus given back by a dialog or a menu doesn't open that button's tooltip. A form dialog opens with focus in its first field.
- **A11Y-5** Sortable headings are buttons, and say which way they're sorted to screen readers.
- **A11Y-6** Icon-only buttons have a name that includes the record, such as "Edit Northwind Traders".
- **A11Y-7** On the pipeline, a focused card can be picked up with Space, moved between and within columns with the arrow keys, dropped with Space and put back with Escape, and each step is announced. The card's menu gives a second way to change stage.
- **A11Y-8** Each chart has a name, a one-line summary, and its figures as a table that screen readers can read. Meaning never depends on color alone: stages and statuses always carry their name.
- **A11Y-9** Animations are short, and are turned off when the computer asks for reduced motion.

## Design

### The frame

- **A top bar**: a `--panel` panel (white, or black in dark mode) with 16-pixel corners and no outline, 16 pixels in from the top and sides of the window. It stays in view when the page scrolls. It holds:
  - On the left, the wordmark "Accountable", with a small Sea Green dot ringed in `--ink` as its mark: Midnight in light mode, Sea Mist in dark mode.
  - In the middle, the five sections in this order, each with its icon: Dashboard, Organizations, Contacts, Deals, Pipeline. The current section is an `--inverse` pill with `--on-inverse`, bold text (Midnight with white in light mode, Sea Mist with Midnight in dark mode), so it's marked by more than color alone.
  - On the right, the search box (SEARCH-1), a "New deal" button and the round initials button that opens the menu (USER-5).

  The sections stay centered in the space between the wordmark and the group on the right, and everything fits at 1280 pixels. A top bar leaves the full width of the window for the pipeline.
- The sign-in and name screens have no top bar (`users.md`).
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

Signed out, every path shows the sign-in screen, and at a person's first sign-in, the name screen, with the address left as it is (AUTH-1, USER-1).
