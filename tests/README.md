# Tests

The same setup in each site repo — dsmirnov.dev, ai-map and smirnova.nl — so a failure reads and is fixed the same
way everywhere. Files marked *shared* are identical in all three; change them in one repo and copy them to the others.

```
scripts/test.mjs          shared   `npm test`: builds the site, then runs vitest
vitest.config.ts          shared   vitest settings
.github/workflows/ci.yml  shared   GitHub Actions: `npm ci`, `npm test` on every push to main and pull request
tests/
  README.md               shared   this file
  lib/dist.ts             shared   helpers for reading the built site in dist/
  common.test.ts          shared   checks every site must pass on its built output
  site.ts                 per site what common.test.ts needs to know about this site (base path, fonts, ...)
  <topic>.test.ts         per site the site's own checks, one file per topic
```

## Rules

- **Framework:** [Vitest](https://vitest.dev), the same major version in every repo. Tests are TypeScript
  (`*.test.ts`), in `tests/`, named by topic. Helpers go in `tests/lib/`.
- **Run:** `npm test` builds the site and runs every test; `npm test -- --no-build` skips the build for a quick
  rerun; arguments after `--` go to vitest (`npm test -- tests/common.test.ts`). Do not run `npx vitest` directly:
  `scripts/test.mjs` explains the Windows path problem it avoids.
- **Built-output tests read `dist/`** through `tests/lib/dist.ts`. They never skip because the build is missing:
  `npm test` always builds first, and a test that finds no output fails.
- **Names say what broke.** Shared checks start with the site's name; per-page checks name the page
  (`common.test.ts > dsmirnov.dev: every page > lab.html declares its language and has a title`). Assertion
  messages name the file and the value, so a failure needs no second run to locate.
- **`tests/site.ts` holds the differences.** A site that does not yet follow a shared rule says so there (for
  example `fontFamilies: null`), and the check shows as skipped rather than being deleted.

## What every site is checked for (`common.test.ts`)

- The build has pages; every page declares its language and has a title.
- Every `href`, `src` and `srcset` on the site points at a file in the build, a `_redirects` rule, or a path
  `site.ts` lists as served by another app.
- Nothing loads from a font service or a CDN.
- Fonts cannot shift after first paint (when `site.ts` lists the bundled families): fonts are declared in the page,
  `font-display: block`, served from the site and preloaded; every other family is a system font.
