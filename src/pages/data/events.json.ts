import type { APIRoute } from 'astro';
import { getEvents, getTools, datasetJson } from '../../lib/data';

export const GET: APIRoute = async () => {
  const [events, tools] = await Promise.all([getEvents(), getTools()]);
  return new Response(JSON.stringify(datasetJson(events, tools)), { headers: { 'Content-Type': 'application/json' } });
};
