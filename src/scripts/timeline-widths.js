// How much of the timeline fits the visible width: the "Show" menu. Shared by the page, which renders the menu
// so it has its final width at first paint, and by timeline.js, which acts on it. `id` is the value of `show=` in
// the URL (docs/timeline.md).
export const WIDTHS = [
  { id: 'all', label: 'Whole timeline', months: 0 },
  { id: '4y', label: '4 years', months: 48 },
  { id: '2y', label: '2 years', months: 24 },
  { id: '12m', label: '12 months', months: 12 },
  { id: '6m', label: '6 months', months: 6 },
  { id: '3m', label: '3 months', months: 3 },
  { id: '1m', label: '1 month', months: 1 },
];
export const DEFAULT_MONTHS = 6;
