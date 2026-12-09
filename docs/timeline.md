# Spec: timeline page

The timeline (`/timeline/`) is a time plot, not a table: every event is a dot at its exact date. Code:
`src/pages/timeline.astro`, `src/scripts/timeline.js` (d3, SVG), `src/styles/timeline.css`.

## Plot

- **x** is the exact date (`d3.scaleTime`). The plot reads from bottom left to top right: months and years
  on a bottom axis, months repeated at the top, rows stacking upward from the baseline.
- **One plot** (default): all events share one area, colored by lane. **By lane**: one band per lane, with
  lane names in a left column.
- **Dot size = significance**, radius 4 / 6.5 / 10 px (diameters 8, 13, 20; area about 1 : 2.6 : 6), so the
  levels are easy to tell apart. Open-weights models are drawn hollow.
- **Labels**: each dot carries 2–3 words naming the key thing (model, tool, protocol, company). Taken from
  the event's `label` field (max 30 characters) if set, else the products joined if they fit in 24
  characters, else the first product, else the title shortened. Font 12 px, 13 px for landmarks.
- **Packing**: labels never overlap. Events are placed greedily, by significance (landmarks first, nearest the
  axis), then date, into the first row where the dot plus its measured label fits. Row height 24 px.
- **Show menu (view width)**: the plot always covers the whole timeline; the menu sets how many months fit
  in the visible width: Whole timeline, 4 years, 2 years, 12 months (default), 6 months, 3 months. The rest is
  reached by scrolling sideways. The first view shows the most recent months; changing the width, the filters
  or the window size keeps the date at the centre of the view. The status line shows the months in view and
  how many events they hold. (A monthly overview histogram with a brush, range presets and a Fit/Zoom
  control existed before and were removed.)
- Axis: a "ChatGPT launch" marker; the first month's year label is skipped when the next January is too
  close, so axis labels never collide.

## Hover card

Hovering or focusing a dot dims the others and opens a card next to it (position: fixed, stays open for
220 ms so the pointer can move into it and click links):

- category and significance;
- title and the exact date written out;
- description;
- organization, product, event type, tracked tool links;
- source link with an `official` pill when the source is the vendor's own, the verification pill;
- **Also**: secondary sources (see [sources.md](sources.md));
- tags; "Full record" (opens the detail panel) and "Link to this event".

Deep links: `/timeline/#<event id>` selects and scrolls to the event. Ids are permanent.

## Lanes and colors

Nine lanes, each a categorical color token (`--s1`…`--s9` in `src/styles/global.css`, separate light and
dark values, checked with the dataviz palette validator for adjacent-pair color-vision separation):

| Lane | Token | Covers |
|---|---|---|
| Models | s1 | frontier and open-weights models |
| Coding tools | s2 | AI IDEs, IDE assistants, CLI and cloud coding agents, agent dev environments, code review |
| Platforms & protocols | s3 | APIs, SDKs, protocols (MCP, A2A, ...) |
| Assistants & agents | s4 | consumer assistants and agents |
| Funding & deals | s5 | rounds, acquisitions, partnerships |
| Industry | s6 | company and market events |
| People | s9 | hires, departures, CEO and chief scientist changes, founders leaving to start labs |
| Policy & safety | s7 | regulation, government action, safety and security incidents |
| Research | s8 | papers, benchmarks, results |

Red/orange can't be fully separated with nine hues, so red goes to the smallest lane (Research). The lanes
and categories live in `data/taxonomy.yaml`; the dev server must be restarted after changing it.

## People category

Leadership and talent moves at frontier labs are tracked as events in the People lane (category `people`):
for example Karpathy's moves, Suleyman to Microsoft, Leike and Schulman to Anthropic, Shazeer back to Google,
Zoph's returns, the Nvidia board reinstating Jensen Huang. Same sourcing rules as other events.

## Filters

- **Lane chips**: a click shows only that lane; clicking it again (while it is the only one) shows all lanes.
  Ctrl+click (⌘+click on Mac) adds a lane to the selection or removes it; removing the last one shows all
  lanes again, and Ctrl+clicking while all are shown starts a selection with that lane.
- Significance (All / Major+ / Landmarks) and text search combine with the lane selection.

## Event log

The list below the plot shows every event that passes the filters, grouped by quarter, **newest
first**: the latest quarter on top and, within a quarter, the latest event on top. Clicking a row
selects the event on the plot.
