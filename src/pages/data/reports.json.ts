import type { APIRoute } from 'astro';
import { getReports } from '../../lib/data';

export const GET: APIRoute = async () => {
  const reports = await getReports();
  const out = reports.map(r => ({ id: r.id, ...r.data }));
  return new Response(JSON.stringify(out, null, 2), { headers: { 'Content-Type': 'application/json' } });
};
