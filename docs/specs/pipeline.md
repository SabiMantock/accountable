# Pipeline

The deals as cards on a board, one column per stage. The summary and the index of area files are in `docs/spec.md`.

See also `deals.md` for the stage rules a move applies (STAGE-2), `ui.md` for moving a card with the keyboard (A11Y-7), and `data-and-api.md` for the deals table and the move route.

## Requirements

### Pipeline (PIPE)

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

## Design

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

### Card order

`position` numbers the cards in each column from 0 at the top. A move names the target stage and the place in that column, clamped to the column's length. The backend takes the card out of its old column, puts it in at that place and renumbers both columns, all in one transaction. A new deal goes in at position 0, and deleting a deal renumbers its column. With a few hundred deals that's instant. The frontend's `applyMove` follows the same rule, so the instant update matches what the server saves.

## Decisions and limits

5\. **The Won and Lost columns keep every closed deal.** That's fine at a few hundred deals. The columns may need a time limit after a year or two of use.

16\. **Keyboard dragging was the riskiest part.** dnd-kit's keyboard dragging works from lane and place rather than screen position, and the card's "Move to" menu is the dependable keyboard route for changing stage. The tests cover both.
