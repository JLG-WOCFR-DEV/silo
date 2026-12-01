import { defineConfig } from 'vitest/config';

// Mode « artifact » : un seul script, assemblé en page claude.ai par scripts/artifact.mjs.
export default defineConfig(({ mode }) => ({
  base: './',
  server: {
    host: true,
    port: 5173
  },
  build:
    mode === 'artifact'
      ? {
          outDir: 'dist-artifact',
          modulePreload: false,
          rolldownOptions: { output: { codeSplitting: false } }
        }
      : {},
  test: {
    exclude: ['node_modules', 'dist', 'dist-artifact', 'e2e'],
    // The world/* suites generate full cities (CityGenerator) and take 3–4.5 s
    // each on an idle machine, too close to Vitest's 5 s default: under parallel
    // load they time out without any assertion failing.
    testTimeout: 30_000
  }
}));
