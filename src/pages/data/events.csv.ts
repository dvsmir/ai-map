import type { APIRoute } from 'astro';
import { getEvents } from '../../lib/data';

// Same columns as the original CSV, plus `tools`, `label` and `secondary_sources`. Lists are joined with ';'.
const COLS = ['id', 'date', 'date_precision', 'year', 'quarter', 'in_window', 'title', 'organization', 'product', 'category',
  'event_type', 'significance', 'is_developer_tooling', 'open_weights', 'description', 'tags', 'source_url', 'source_type',
  'verification', 'notes', 'tools', 'label', 'secondary_sources'] as const;

const cell = (v: unknown) => {
  if (v === null || v === undefined) return '';
  const s = Array.isArray(v) ? v.join(';') : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const GET: APIRoute = async () => {
  const events = await getEvents();
  const rows = events.map(e => COLS.map(c => cell((e as Record<string, unknown>)[c])).join(','));
  return new Response([COLS.join(','), ...rows].join('\r\n') + '\r\n', { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
};
