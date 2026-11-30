import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    testTimeout: 15000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'lcov', 'html', 'cobertura'],
      reportsDirectory: './coverage',
      include: [
        // Mirrors the SonarQube scope (sonar.sources=src minus sonar.coverage.exclusions) so every file
        // Sonar measures is also measured here.
        'src/components/**',
        'src/domain/**',
        'src/hooks/**',
        'src/services/**',
        'src/stores/**',
        'src/utils/**',
        'src/pages/customer/VneidCallbackPage.tsx',
        'src/pages/customer/profile-tabs/NotificationsTab.tsx',
      ],
      exclude: [
        'src/three-engine/**',
        'src/data/**',
        'src/components/mascot/**',
        'src/components/landing/**',
        'src/test/**',
        'src/main.tsx',
        'src/vite-env.d.ts',
        '**/*.d.ts',
        '**/*.test.ts',
        '**/*.test.tsx',
        '**/__tests__/**',
      ],
      thresholds: {
        lines: 92,
        functions: 92,
        statements: 92,
        branches: 92,
      },
    },
  },
});
