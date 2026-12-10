// What the shared checks in tests/common.test.ts need to know about this site. See tests/README.md.
import type { SiteTestConfig } from './lib/dist';

export const site: SiteTestConfig = {
  name: 'ai-map',
  // The default mount (MOUNT=path in astro.config.mjs): dsmirnov.dev/ai-map.
  base: '/ai-map/',
  servedElsewhere: [],
  // Bundled in src/layouts/Base.astro (docs/style.md, "Font delivery").
  fontFamilies: ['Site Mono', 'Site Sans'],
};
