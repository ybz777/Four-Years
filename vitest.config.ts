import { defineConfig } from 'vitest/config';

// `FINDER=1 npx vitest run` regenerates tests/fixtures/reachability.json instead of running the suite.
const finder = Boolean(process.env.FINDER);

export default defineConfig({
  test: {
    include: finder ? ['scripts/**/*.finder.ts'] : ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 60000,
  },
});
