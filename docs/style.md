# Style

The site's visual style ("instrument"). `src/styles/global.css` implements it; change this file and
the stylesheet together.

**Principles.** One dark theme; there is no light variant, and `color-scheme: dark` is declared so
browser chrome matches. Monospace carries structure (navigation, headings, labels, dates, numbers);
a sans serif carries reading text. Colour is reserved: text is ink, one sky-blue accent marks links,
focus and the active state, and categorical colours appear only where they encode data. No
gradients, shadows or decorative backgrounds.

**Colour tokens.**

| Token | Value | Use |
|---|---|---|
| `--bg` | `#0b0d10` | Page ground |
| `--surface` | `#111418` | Panels, hovered rows |
| `--ink` | `#e6e8eb` | Primary text, headings |
| `--ink-2` | `#9aa2b0` | Secondary text, section labels, dates |
| `--ink-3` | `#7a8291` | Small labels, metadata, footer |
| `--rule` | `#22262d` | Borders, nav and section dividers |
| `--band` | `#171a20` | Row dividers, pill backgrounds |
| `--focus` | `#7dd3fc` | Links, focus ring, active nav underline |

**Type.** Mono: JetBrains Mono, weights 400 and 500 only. Sans: Inter (variable), 400 to 600. Each
stack ends in system fonts and a generic family. In CSS they are named `'Site Mono'` and
`'Site Sans'`; see Font delivery below.

| Role | Font | Size and treatment |
|---|---|---|
| Body | sans | 14px on data-dense pages, 15px on prose pages; line-height 1.5 to 1.6 |
| Page title (h1) | mono 500 | `clamp(1.5rem, 3vw, 2.1rem)`, line-height 1.15, letter-spacing -0.02em, `--ink` |
| Lede under the title | sans | 15 to 16px, `--ink-2`, max 68ch |
| Section label (h2) | mono 500 | 13px, uppercase, letter-spacing 0.06em, `--ink-2` |
| Small label | mono 400 | 11px, uppercase, letter-spacing 0.07em, `--ink-3` |
| Dates and numbers | mono | 12px in rows, `font-variant-numeric: tabular-nums` |

**Components.**

- *Site nav.* Full width, at least 48px tall, `--bg` with a `--rule` bottom border, mono 12px. Two
  groups, each kept on one line. First the brand (mono 500, 13px, `--ink`, ending in a `/` in
  `--ink-3`) with the outbound link `dsmirnov.dev ↗` beside it in `--ink-3`; then the section links,
  lowercase, `--ink-2`, turning `--ink` on hover, the current one with a 2px `--focus` underline.
  When both groups do not fit, the sections wrap to a second row starting under the brand, each row
  48px tall; nothing is hidden at any width. dsmirnov.dev uses the same pattern.
- *Panel.* `--surface` fill, 1px `--rule` border, 6px radius.
- *Ruled row list.* Rows padded 9px 4px, divided by a 1px `--band` line; the date or period comes
  first, in its own mono 12px `--ink-2` column, then the title (sans 500, `--ink`) and its context in
  `--ink-2`. Below 560 to 640px wide the date moves above the title.
- *Pill.* Mono 11px, padding 1px 7px, 3px radius, `--band` fill, `--ink-2` text.
- *Links and focus.* Links are `--focus`; the focus ring is 2px `--focus`, offset 2px.
- *Footer.* `--rule` top border, 12.5px, `--ink-3`.

**Font delivery.** Fonts are bundled and painted once, the same way as on dsmirnov.dev. `Base.astro`
imports the Latin subset of JetBrains Mono 400 and 500 and Inter's variable font (~95 KB in all) from
the `@fontsource` packages as files, preloads each one, and declares them in an inline `@font-face` with
`font-display: block`, so the browser holds text until the real font arrives instead of painting a
fallback and swapping. Until 2026-12-10 the fonts came from the `@fontsource` CSS with
`font-display: swap`: every page painted in Consolas and Segoe UI first and jumped when the fonts
landed. The families are named `'Site Mono'` and `'Site Sans'`, not `'JetBrains Mono'` and `'Inter'`,
so a browser extension that injects `@font-face` for a popular family cannot override them, and a
reader with either font installed sees the same page as everyone else. Every other family in a stack
is a system font. Other scripts (a Cyrillic name, a Greek letter) fall back to system fonts glyph by
glyph. `tests/common.test.ts` (shared with dsmirnov.dev and smirnova.nl) holds these rules on every built page.
