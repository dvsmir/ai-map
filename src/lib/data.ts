// Shared build-time data access: events with derived fields, tools, screenshots, URL helper.
import { getCollection, type CollectionEntry } from 'astro:content';
import shots from '../../data/screenshots.json';
import { taxonomy, laneOf } from './taxonomy';

export type Tool = CollectionEntry<'tools'>;
export interface Shot { file: string; url: string; caption: string; captured: string; width: number; height: number }
export interface Event extends Omit<CollectionEntry<'events'>['data'], never> {
  id: string; year: number; quarter: string; in_window: boolean;
}

const CHATGPT = '2022-11-30';

/** Join a path onto the configured base, e.g. url('tools/codex/'). */
export function url(path = ''): string {
  const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
  return base + path.replace(/^\//, '');
}

export async function getEvents(): Promise<Event[]> {
  const list = await getCollection('events');
  return list
    .map(({ id, data }) => {
      const [y, m] = data.date.split('-').map(Number);
      return { id, ...data, year: y, quarter: `${y}-Q${Math.floor((m - 1) / 3) + 1}`, in_window: data.date >= CHATGPT };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || b.significance - a.significance || a.id.localeCompare(b.id));
}

export async function getTools(): Promise<Tool[]> {
  const list = await getCollection('tools');
  const order = { active: 0, sunsetting: 1, sunset: 2 } as const;
  return list.sort((a, b) => order[a.data.status] - order[b.data.status] || a.data.name.localeCompare(b.data.name));
}

export type Report = CollectionEntry<'reports'>;

/** "State of" reports, newest first. */
export async function getReports(): Promise<Report[]> {
  const list = await getCollection('reports');
  return list.sort((a, b) => b.data.date.localeCompare(a.data.date) || a.id.localeCompare(b.id));
}

export function screenshotsFor(id: string): Shot[] {
  return ((shots as Record<string, Shot[]>)[id] ?? []);
}

export const lastUpdated = (events: Event[]) => events.reduce((m, e) => (e.date > m ? e.date : m), '');

/** Dataset in the shape of the original single-file JSON, plus taxonomy and tool names for the page. */
export function datasetJson(events: Event[], tools: Tool[]) {
  const count = (k: keyof Event) => events.reduce<Record<string, number>>((m, e) => { const v = String(e[k]); m[v] = (m[v] ?? 0) + 1; return m; }, {});
  return {
    meta: {
      title: 'AI landscape timeline: models, developer tooling and industry events',
      compiled: lastUpdated(events),
      event_count: events.length,
      developer_tooling_events: events.filter(e => e.is_developer_tooling).length,
      landmark_events: events.filter(e => e.significance === 3).length,
      counts: { by_year: count('year'), by_category: count('category'), by_verification: count('verification') },
      caveats: taxonomy.caveats,
    },
    taxonomy: {
      lanes: taxonomy.lanes,
      categories: Object.fromEntries(Object.entries(taxonomy.categories).map(([k, v]) => [k, { name: v.name, lane: laneOf(k).id }])),
      significance: taxonomy.significance,
      verification: Object.fromEntries(Object.entries(taxonomy.verification).map(([k, v]) => [k, v.name])),
    },
    tools: Object.fromEntries(tools.map(t => [t.id, t.data.name])),
    events,
  };
}
