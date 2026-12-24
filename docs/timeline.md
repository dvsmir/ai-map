# Spec: timeline page

The timeline is the home page (`/`; `/timeline/` forwards there). It is a time plot, not a table: every event is a dot at its exact date. Code:
`src/pages/timeline.astro`, `src/scripts/timeline.js` (d3, SVG), `src/styles/timeline.css`.

## Plot

- **x** is the exact date (`d3.scaleTime`). The axis is at the top, years on its first line and months on its second,
  and events hang from it in rows. A plot higher than about 640 px repeats the months at the bottom.
- **One plot** (default): all events share one area, colored by lane. **By lane**: one band per lane, with
  lane names in a left column.
- **Dot size = significance**, radius 3.5 / 5 / 8 px (diameters 7, 10, 16; area about 1 : 2 : 5), so the
  levels are easy to tell apart. Open-weights models are drawn hollow.
- **Labels**: each dot carries 2–3 words naming the key thing (model, tool, protocol, company). Taken from
  the event's `label` field (max 30 characters) if set, else the products joined if they fit in 24
  characters, else the first product, else the title shortened. Font 12 px, 13 px for landmarks. Labels of notable
  events are grey, those of major events and landmarks white and bolder, so the main events stand out in a full plot.
- **Packing** (`pack`): labels never overlap. Events are placed greedily, by significance (landmarks first, nearest the
  axis), then lane in filter order (Coding tools first), then date, into the first row where the dot plus its
  measured label fits. The label goes to the right of the dot, or to the left where only that side is free. Row
  height 20 px.
- **One screen high** (`maxRows`): the rows stop where the window does, but there are at least 20; in By lane each lane
  has at most 6. Events that get no label within that are **bare dots** under the rows, at their date, 8 px apart, at
  most 9 deep; their name is in the tooltip and a click opens the same popup. **+N more** counts the events
  without a label per month (per quarter or year when months are too narrow) and opens a closer view of that period. The
  1-month view has no limit, so every event can be reached with its label.
- **Show menu (view width)**: the plot always covers the whole timeline; the menu sets how many months fit
  in the visible width: Whole timeline, 4 years, 2 years, 12 months, 6 months (default), 3 months, 1 month. Zoomed in to
  3 months or less, the axis also gets faint day lines with day numbers (every Monday, or every day when a
  day is at least 28 px wide). Ctrl+scroll over
  the plot (or a trackpad pinch) steps through the same widths, wheel up to zoom in, keeping the date under
  the pointer in place. The rest is
  reached by scrolling sideways. The first view shows the most recent months; changing the width, the filters
  or the window size keeps the date at the centre of the view. The status line shows the months in view and
  how many events they hold. (A monthly overview histogram with a brush, range presets and a Fit/Zoom
  control existed before and were removed.)
- Axis: a "ChatGPT launch" marker, its note left of the line and left out when there is no room; the first month's
  year label is skipped when the next January is too close, so axis labels never collide.

**Why it hangs from the top** (changed 2026-12-24). Rows used to stack up from an axis at the bottom, without a limit. The
daily collection made December 2026 five to ten times denser than any month before it (164 events), the plot grew to
3,600 px, and the first screen showed only the tip of the December column: 24 of the 309 events in range, none in the left
half. What saved height, measured at 1440 px: rows of 20 px instead of 24 (−17%) and labels on either side of the
dot (−17%, on Major+ −7%). An empty 150 px margin on the right, kept for labels, became
12% more width for the dates.

## Narrow screens: folded filters, one line

Up to 640 px wide the plot collapses into a single line (`renderLine` in `timeline.js`), because the full plot is
some 5,800 px tall on a phone and pushed the event log seven screens down. The log is the main view there.

- The line covers the whole timeline at the width of the screen, 60 px high, with year labels. Every event that passes
  the filters is a dot in its lane color, radius 1.25 / 2 / 3.5 px by significance, landmarks on top. No labels, no popup.
- It is pinned to the top of the screen while the log scrolls under it. A marker with the month shows where
  the log is: the first row below the line, or the event card while it is open there. Over the last screen
  the reading edge moves down to the bottom, so the marker reaches the oldest event.
- A tap, or a sideways drag, scrolls the log to the event nearest that date. It selects nothing. The marker stays on
  that event until the next scroll. A vertical swipe that starts on the line scrolls the page as usual.
- The status line, the legend, the Show menu and the layout switch are hidden. `show` and `layout` stay in the URL and
  apply again when the window gets wider.

The filters (lanes, significance, category and search) fold under a "Filters" button, closed when the page opens. They
took most of the first screen. The button names the active filters ("Models · Landmarks · “claude”"), so a filtered
link does not look like the full list. It stays open while filters are changed, until it is tapped again.

The 640 px limit is in both `timeline.js` (`NARROW`) and `timeline.css`, and so is the height of the line.

## Popup and event card

Clicking a dot (or Enter/Space on a focused dot) dims the others and opens a popup next to it; hovering
opens nothing. Clicking the same dot again, clicking elsewhere, Escape or scrolling closes it. The popup
does not change the selection. It shows:

- category and significance;
- title and the exact date written out;
- description;
- organization, product, event type, tracked tool links;
- source link with an `official` pill when the source is the vendor's own, the verification pill;
- **Also**: secondary sources (see [sources.md](sources.md));
- tags; "Full record", which selects the event in the log.

The event card (the full record) belongs to the log: it shows the event selected there and is hidden when
nothing is selected, which is the state on page load. Clicking a row selects it and scrolls the plot to its
dot; clicking the selected row again clears the selection. When the filters hide the selected row, the
selection is cleared. Wide screens keep the card sticky beside the log; below 1100 px it opens in the log, right under
its row (see Event log).

Deep links: `/#<event id>` selects the event in the log and scrolls to it; selecting a row updates the hash. Old `/timeline/#<event id>` links still
work: that page forwards to `/` with the same query and `#<event id>`. Ids are permanent.

Filters and view settings in the URL: every control that differs from its default is written to the query
string as it changes (`history.replaceState`, so no history entries), and a link with them opens the same view:

| Parameter | Values | Default (left out) |
|---|---|---|
| `lanes` | lane ids from `data/taxonomy.yaml`, comma-separated: `devtools,models` | all lanes |
| `cat` | one category id from `data/taxonomy.yaml`: `model_gateway`; it selects that category's lane, and `lanes` is left out | all categories |
| `sig` | `major` (Major+), `landmark` (Landmarks) | All |
| `q` | the search text, spaces as `+` | empty |
| `show` | `all`, `4y`, `2y`, `12m`, `3m`, `1m` (ids in `src/scripts/timeline-widths.js`) | `6m` |
| `layout` | `lanes` (By lane) | One plot |

Example: `/?lanes=devtools&sig=major&q=claude&show=12m#<event id>`. An unknown value is ignored and that
setting keeps its default (unknown lane ids are dropped; none left means all lanes); other parameters, such as
`utm_…`, are kept. The scroll position is not in the URL: a shared link opens at the most recent months, or
centred on the `#<event id>` event. The filters win over the hash: a link whose own filters hide its event
(`?sig=landmark#<a notable event>`) opens with nothing selected, and a hash change to a hidden event keeps the
current selection.

## Lanes and colors

Nine lanes, each a categorical color token (`--s1`…`--s9` in `src/styles/global.css`, dark values (the site has one dark theme), checked with the dataviz palette validator for adjacent-pair color-vision separation):

| Lane | Token | Covers |
|---|---|---|
| Coding tools | s2 | AI IDEs, IDE assistants, CLI and cloud coding agents, agent dev environments, spec-driven frameworks, code review, app builders |
| Assistants & agents | s3 | consumer assistants and always-on agents |
| Platforms & protocols | s4 | APIs, SDKs and agent frameworks, trackers as agent hubs, protocols (MCP, A2A, ...), API gateways, evals and observability, infrastructure |
| Models | s1 | frontier, open-weights and decision models |
| Policy & safety | s5 | regulation, government action, safety and security incidents |
| Industry | s6 | company and market events |
| Research | s7 | papers, benchmarks, results |
| Funding & deals | s8 | rounds, acquisitions, partnerships |
| People | s9 | hires, departures, CEO and chief scientist changes, founders leaving to start labs |

In the one-plot layout the same order stacks the dots (see Packing).

The order is a choice (Coding tools first); colors were then assigned so that every pair of
neighbouring lanes passes the validator on the dark surface (worst adjacent pair: CVD ΔE 10.1, normal
vision ΔE 19.4). Changing the order means re-running the validator and, if needed, reassigning colors. The lanes
and categories live in `data/taxonomy.yaml`; the dev server must be restarted after changing it.

## People category

Leadership and talent moves at frontier labs are tracked as events in the People lane (category `people`):
for example Karpathy's moves, Suleyman to Microsoft, Leike and Schulman to Anthropic, Shazeer back to Google,
Zoph's returns, the Nvidia board reinstating Jensen Huang. Same sourcing rules as other events.

## Filters

- **Lane chips**: a click shows only that lane; clicking it again (while it is the only one) shows all lanes.
  Ctrl+click (⌘+click on Mac) adds a lane to the selection or removes it; removing the last one shows all
  lanes again, and Ctrl+clicking while all are shown starts a selection with that lane.
- **Category menu**: every category from `data/taxonomy.yaml`, grouped by lane, with its event count. A lane
  holds several categories (Platforms & protocols has six), so this is how to see only gateways or evals.
  Picking one shows that category and selects its lane chip; "All categories" or any lane click goes back to
  filtering by lanes.
- Significance (All / Major+ / Landmarks) and text search combine with the lane or category selection.
- The page opens on All. Major+ as the default was tried on 2026-12-24 and dropped: it hid too much. The size of the dots
  and the grey labels of notable events already set the major ones apart.

## Nothing moves on opening

The page is laid out in its final shape before the script runs, so nothing jumps when it does (until
2026-12-10 the filters dropped a row and the event log flashed up and was pushed away, a layout shift of
0.6 to 0.7). The lane chips with their counts, the category menu, the "Show" menu (`src/scripts/timeline-widths.js`, shared
with the script) and the default "One plot" layout are rendered by `index.astro`; `timeline.js` wires
them up and refreshes the counts. Until the first draw the plot holds a screen's height
(`.plot-wrap:not(.drawn)`), and because the drawn plot can be lower, the event log stays hidden until then. Fonts are preloaded and block
rather than swap (docs/style.md, "Font delivery"). Measured with the browser's layout-shift entries:
0.000 on a phone and at most 0.003 on desktop, where a font sometimes arrives a moment late (0.013 on a phone if the fonts
come after the data). On a phone the log is on the first screen, so three things are held until the script runs: the
height of the line, a screen's height for the empty log, and the event card is rendered `hidden`.

## Event log

The list below the plot shows every event that passes the filters, grouped by quarter, **newest
first**: the latest quarter on top and, within a quarter, the latest event on top. Clicking a row
selects it and shows its event card. Each row has the lane dot, the title and a meta line (date ·
organization · category, plus "Landmark"). The description, verification and sources are shown
only in the event card, not in the log.

The event card (`#detail`). From 1100 px wide it sits beside the log, sticky,
the log taking a third of the width and the card two thirds, and clicking a row updates it without scrolling
the page. On narrower screens it opens inside the log, right under its row (`placeDetail`), without the title and date the
row already shows. The tapped row stays where it was, also when a card further up closes, and the page
scrolls only if the card would end below the window. (Until 2026-12-24 it stacked above the log and a tap jumped up
to it, which lost your place among hundreds of rows.)
