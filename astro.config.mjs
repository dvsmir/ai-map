// @ts-check
import { defineConfig } from 'astro/config';

// Where the site is mounted. MOUNT=path (default): dsmirnov.dev/ai-map via a Worker route.
// MOUNT=subdomain: its own hostname. Must match the wrangler environment that is deployed.
const mount = process.env.MOUNT ?? 'path';
const base = mount === 'subdomain' ? '/' : (process.env.MOUNT_BASE ?? '/ai-map');
const site = mount === 'subdomain' ? (process.env.SITE_URL ?? 'https://ai.dsmirnov.dev') : 'https://dsmirnov.dev';

export default defineConfig({
  site,
  base,
  output: 'static',
  trailingSlash: 'ignore',
});
