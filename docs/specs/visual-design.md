# Visual design

How Accountable looks: fonts, colors in both modes, shapes, motion and the mockups. The summary and the index of area files are in `docs/spec.md`.

See also `light-and-dark-mode.md` for how the modes switch, and `ui.md` for contrast (A11Y-3).

## Design

### Fonts

All three fonts are bundled through Fontsource, so they work offline.

- **Instrument Sans** for headings and body text.
- **JetBrains Mono** for money, percentages, counts and other figures, with tabular numbers so columns line up.
- **Instrument Serif** for accents only: the dashboard greeting and the sign-in screen's tagline, and nowhere else.

| Use | Size and weight |
|---|---|
| Page title (h1) | 28px, 600 |
| Panel title (h2) | 18px, 600 |
| Body and table text | 14px, 400, line height 1.5 |
| Small text (meta, chart axes) | 13px; nothing smaller |
| Dashboard figures | 30px JetBrains Mono, 500 |
| Dashboard greeting | 38px Instrument Serif |
| Sign-in tagline | 24px Instrument Serif |

### Colors

Every color is a token in `frontend/src/styles/tokens.css`, with a value for each mode, and components and charts use only the tokens. Light mode uses the brand colors, plus darker shades that pass WCAG AA, checked against white and the page background. Dark mode uses the brand's dark surfaces, a `#04232E` page with black panels and cards, and lighter shades for text, checked against black, the page, the lane and Midnight. Where a ratio below is given for dark mode, it's the lowest of those.

**Surfaces and ink**

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--page` | `#F0F4F5` | `#04232E` | Page background |
| `--panel` | `#FFFFFF` | `#000000` | Panels, cards, the top bar, and the inside of fields and checkboxes |
| `--raised` | `#FFFFFF` | `#073B4C` Midnight | Things that float: dialogs, menus, the calendar, the pickers' lists and the search results |
| `--lane` | `#E6EDEF` | `#0A2D39` | Pipeline lanes, hover backgrounds |
| `--rule` | `#E3EAEC` | `#1A2E35` | Faint dividers inside panels |
| `--ink` | `#073B4C` Midnight | `#CDD8DB` Sea Mist | All main text (light 12.1:1 on white, dark 8.3:1) |
| `--ink-muted` | `#52707A` | `#93A9B0` | Secondary text, labels, meta (light 5.3:1 on white and 4.8:1 on the page, dark 4.9:1) |
| `--ink-muted-on-lane` | `#49656F` | `#96ABB2` | Muted text on the pipeline's lanes (light 5.25:1, where `--ink-muted` is 4.48:1, dark 6.1:1), and still 4.5:1 on a lane tinted under a dragged card |
| `--midnight` | `#073B4C` | `#073B4C` | Text and icons on bright fills, such as Sea Green and Sea Mist (6.4:1 or more), and the background of tooltips and messages |
| `--inverse` | `#073B4C` Midnight | `#CDD8DB` Sea Mist | Fills that stand out from the panels: the current section, the chosen status filter and activity type, today's follow-up date and the skip link |
| `--on-inverse` | `#FFFFFF` | `#073B4C` | Text on `--inverse` (light 12.1:1, dark 8.3:1) |
| `--on-inverse-muted` | `#CDD8DB` | `#2E5563` | Counts on the chosen status filter (light 8.3:1, dark 5.6:1) |
| `--field-border` | `#7A9199` | `#7A9199` | Form field outlines (light 3.3:1 on white, dark 3.6:1) |
| `--slate` | `#7A9199` | `#7A9199` | Lost in charts, and the ring on Lost's dot |
| `--focus` | `#118AB2` Cerulean | `#06D6A0` Sea Green | The focus ring (light 4.0:1 on white, dark 6.4:1) |

**Brand colors** are the same in both modes, for fills, dots and charts:

| Token | Value | Used for |
|---|---|---|
| `--sea-green` | `#06D6A0` | Primary buttons (Midnight text, 6.4:1), Won, chart fills |
| `--marigold` | `#FFC145` | Qualified, chart fills, the initials button (Midnight text, 7.5:1) |
| `--coral` | `#F78C6B` | Proposal, chart fills |
| `--cerulean` | `#118AB2` | New, chart fills |
| `--raspberry` | `#EF476F` | Negotiation, chart fills |
| `--sea-mist` | `#CDD8DB` | Lost |

**Text shades** carry a brand color as text. They're darker than the brand color in light mode and lighter, or the brand color itself, in dark mode:

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--sea-green-text` | `#037D5D` (5.1:1) | `#06D6A0` (6.4:1) | Sea Green as text, and the revenue line |
| `--marigold-text` | `#946300` (5.2:1) | `#FFC145` (7.5:1) | Marigold as text |
| `--coral-text` | `#CB380B` (5.1:1) | `#F78C6B` (5.1:1) | Coral as text |
| `--cerulean-text` | `#0F7698` (5.2:1) | `#5CBDE0` (5.6:1) | Cerulean as text, and links |
| `--raspberry-text` | `#D91342` (5.1:1) | `#FF8AA5` (5.4:1) | Alert text, such as the Overdue heading and form errors, and the outline of a field with an error |

**Strong fills** carry white text or a white tick, and are the same in both modes:

| Token | Value | Used for |
|---|---|---|
| `--sea-green-strong` | `#037D5D` | Ticked checkboxes (5.1:1) |
| `--cerulean-strong` | `#0F7698` | The chosen day in the calendar (5.2:1) |
| `--raspberry-strong` | `#D91342` | Late and Overdue badges, the overdue date block and Delete buttons (5.1:1) |
| `--on-strong` | `#FFFFFF` | The white text and ticks on the strong fills |

**Tints** are for badge backgrounds and hover states. In light mode each is about 15% of its color on white, and Midnight text on any of them is above 9.9:1. In dark mode each is about 20% of its color on black (30% for Cerulean, which is darker), and Sea Mist text on any of them is above 10:1.

| Token | Light | Dark |
|---|---|---|
| `--sea-green-tint` | `#DAF9F1` | `#012F23` |
| `--marigold-tint` | `#FFF6E3` | `#33270E` |
| `--coral-tint` | `#FEEEE9` | `#311C15` |
| `--cerulean-tint` | `#DBEDF3` | `#052935` |
| `--raspberry-tint` | `#FDE3E9` | `#351018` |
| `--sea-mist-tint` | `#CDD8DB` | `#34494F` |

`--sea-mist-tint` is the fill of Lost badges and secondary buttons. In light mode it's Sea Mist itself (8.3:1 with Midnight), since a 15% tint of Sea Mist is almost white. In dark mode it's a grey that shows on black and on Midnight (6.5:1 with Sea Mist).

**Shadows and dimming**: `--shadow-float` (menus, dialogs, tooltips and messages) and `--shadow-lift` (a card being dragged) are soft Midnight shadows in light mode and deeper black ones in dark mode. `--overlay`, the dimming behind a dialog, is Midnight at 36% in light mode and black at 60% in dark mode.

**Stage colors**, used for lane dots, badges, the funnel and the pipeline's value bar:

| New | Qualified | Proposal | Negotiation | Won | Lost |
|---|---|---|---|---|---|
| Cerulean | Marigold | Coral | Raspberry | Sea Green | Sea Mist |

The open stages warm up from cool blue to hot pink as a deal gets closer, Won takes the primary Sea Green, and Lost is the neutral.

**Contact status colors**: Lead in Cerulean, Qualified in Marigold and Customer in Sea Green, matching the stages they line up with.

### Shapes and components

- **Radius**: 16px for panels, lanes and the top bar, 12px for cards and menus, 8px for buttons and fields, and full pills for badges and the current section in the top bar.
- **Spacing** on a 4px scale. Panels have 24px of padding.
- **Panels and cards** have no outline and no shadow. Shadows are only for things that float above the page: menus, dialogs and a card being dragged. These sit on `--raised`, which in dark mode is Midnight, a step lighter than the page, since a shadow barely shows on a dark page.
- **Buttons** are 36px tall:
  - Primary: Sea Green with Midnight text, in both modes.
  - Secondary: `--sea-mist-tint` with `--ink` text: Sea Mist with Midnight in light mode, and grey with Sea Mist in dark mode.
  - Danger: `--raspberry-strong` with white text, in both modes.
  - Icon buttons are 32px square and show a tint on hover.
- **Checkboxes** are 20px everywhere. A ticked one is `--sea-green-strong` with a white tick.
- **Badges** have a tint background, `--ink` text and a dot in the full color, such as "● Proposal". The Late and Overdue badges are solid `--raspberry-strong` with white text and a clock icon, in both modes, so they stand out from the stage colors.
- **Links** are `--cerulean-text`, underlined on hover and on focus.
- **Focus ring**: a 2px `--focus` outline, 2px away from the element. That's Cerulean in light mode (4.0:1 on white), and Sea Green where the background is dark: on tooltips and messages, and everywhere in dark mode.
- **Messages** (toasts) appear at the bottom right as a Midnight panel with Sea Mist text, in both modes, and are announced to screen readers.
- No gradients, no outline down one edge of a panel, and no line across the top of the page.

### Motion

Movement lasts 150 to 200ms, for hover, opening dialogs, lifting a card and the gap opening under it. Switching mode has no movement. There's no movement at all when reduced motion is on.

### Mockups

`docs/mockups/d-chosen.html` is the reference for the look of the dashboard and the pipeline, with `d-chosen-dashboard.png` and `d-chosen-pipeline.png` as its screenshots. Open it in a browser and add `#pipeline` to the address to see its board. `tokens.css` and `shared.js` hold the mockups' shared colors and sample figures. The mockups are light mode only. Dark mode has the same layout, with the dark values from the Colors table.

The other three were the options it was chosen from, kept as a record:

| Mockup | Frame | Dashboard | Pipeline |
|---|---|---|---|
| `a-sidebar.html` | Midnight sidebar with labels | Figures in four tiles, then panels on a grid. The funnel's bars are centered | Grey lanes. One card shows the keyboard focus ring |
| `b-top-bar.html` | White top bar | The figures and the revenue chart share one large panel. The funnel's bars grow from the left in steps | Cards straight on the page, with a bar of open value by stage above the board. One card's "Move to" menu is open |
| `c-midnight.html` | Midnight icon rail | A Midnight panel holds the figures and the revenue chart. The funnel is drawn as a funnel | Lanes tinted by stage, with a probability meter on each card. One card is mid-drag, with the gap where it will land |
| `d-chosen.html` | White top bar, from B | B's dashboard | A's grey lanes and cards, under B's header with the bar of open value by stage |

## Decisions and limits

1. **Colors that carry text.** The brand's white text on Cerulean (3.96:1) and on Raspberry (3.62:1) falls short of WCAG AA's 4.5:1, and Sea Green, Marigold and Coral as text on white are under 2.4:1. The brand colors stay as they are for fills, dots and charts. Wherever a color carries text, a text shade from the Colors table is used instead (`--sea-green-text`, `--marigold-text`, `--coral-text`, `--cerulean-text`, `--raspberry-text`): darker in light mode, lighter in dark mode. A fill that carries white text uses a strong shade (`--sea-green-strong`, `--cerulean-strong`, `--raspberry-strong`), the same in both modes.
2. **Stage colors.** There are six stages and five brand colors, and Raspberry is also the alert color. Negotiation shares Raspberry's hue with the Late badge, but the badge is solid `--raspberry-strong`, has a clock icon and says "Late", so the two can't be confused.
3. **Chart colors.** Sea Green, Marigold and Coral fills are under 3:1 against white. Every chart labels its figures in text and has a table behind it, so nothing depends on telling the colors apart.
