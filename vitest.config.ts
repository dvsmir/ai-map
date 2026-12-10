// The same file in each site repo (dsmirnov.dev, ai-map, smirnova.nl); see tests/README.md.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Full names (file > describe > test) and every failure in full, so a failure reads the same in every repo.
    reporters: ['default'],
    testTimeout: 15_000,
  },
});
