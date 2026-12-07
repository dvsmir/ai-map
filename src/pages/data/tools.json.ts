import type { APIRoute } from 'astro';
import { getTools, screenshotsFor } from '../../lib/data';

export const GET: APIRoute = async () => {
  const tools = await getTools();
  const out = tools.map(t => ({ id: t.id, ...t.data, screenshot_pages: t.data.screenshots, screenshots: screenshotsFor(t.id) }));
  return new Response(JSON.stringify(out, null, 2), { headers: { 'Content-Type': 'application/json' } });
};
