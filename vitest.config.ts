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
        'src/services/**',
        'src/stores/**',
        'src/components/auth/ProtectedRoute.tsx',
        'src/components/auth/googleAuthConfig.ts',
        'src/components/auth/AuthContainer.tsx',
        'src/components/auth/GoogleSignInButton.tsx',
        'src/components/auth/VneidSignInButton.tsx',
        'src/components/auth/VneidIdentityCard.tsx',
        'src/pages/customer/VneidCallbackPage.tsx',
        'src/components/lot-detail/SelectedSpotCard.tsx',
        'src/components/lot-detail/MapLegend.tsx',
        'src/components/lot-detail/LotDetailFooter.tsx',
        'src/components/lot-detail/TestScenarioBar.tsx',
        'src/components/lot-detail/MapToolbar.tsx',
        'src/components/lot-detail/LotDetailHeader.tsx',
        'src/components/lot-detail/ParkingSVGMap.tsx',
        'src/components/lot-detail/naviRoute.ts',
        'src/components/lot-detail/naviSlot.ts',
        'src/components/lot-detail/LotDetailSidebar.tsx',
        'src/components/common/PBotSticker.tsx',
        'src/components/parking-multi-ui/**',
        'src/components/notifications/**',
        'src/pages/customer/profile-tabs/NotificationsTab.tsx',
        'src/components/payroll/PayrollUi.tsx',
        'src/components/manager/payroll/**',
        'src/components/staff/payroll/**',
      ],
      exclude: [
        'src/three-engine/**',
        'src/data/**',
        'src/main.tsx',
        'src/vite-env.d.ts',
        '**/*.d.ts',
        '**/*.test.ts',
        '**/*.test.tsx',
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
