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
          rollupOptions: { output: { inlineDynamicImports: true } }
        }
      : {},
  test: {
    exclude: ['node_modules', 'dist', 'dist-artifact', 'e2e']
  }
}));
