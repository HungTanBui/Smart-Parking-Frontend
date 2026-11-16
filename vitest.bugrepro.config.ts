import { defineConfig, mergeConfig } from 'vitest/config';
import baseConfig from './vitest.config';

// Red reproduction tests only. The default config's include glob also matches *.bugrepro.tsx,
// so the default run must pass --exclude '**/*.bugrepro.tsx' (or the team config gets an exclude).
export default mergeConfig(
  baseConfig,
  defineConfig({
    test: {
      include: ['src/**/*.bugrepro.tsx'],
      coverage: { enabled: false },
    },
  })
);
