// How much of the timeline fits the visible width: the "Show" menu. Shared by the page, which renders the menu
// so it has its final width at first paint, and by timeline.js, which acts on it.
export const WIDTHS = [
  { label: 'Whole timeline', months: 0 },
  { label: '4 years', months: 48 },
  { label: '2 years', months: 24 },
  { label: '12 months', months: 12 },
  { label: '6 months', months: 6 },
  { label: '3 months', months: 3 },
  { label: '1 month', months: 1 },
];
export const DEFAULT_MONTHS = 12;
