import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // 프록시 없이 백엔드 CORS로 직접 호출한다. 포트는 백엔드 CORS_ORIGIN(http://localhost:5173)과 같아야 한다.
  server: { port: 5173, strictPort: true },
  test: {
    environment: 'jsdom',
    env: { VITE_API_BASE_URL: '/api/v1' }, // 테스트는 .env와 무관하게 고정

    setupFiles: ['src/test/setup.ts'],
    globals: false,
    css: { modules: { classNameStrategy: 'non-scoped' } },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/main.tsx',
        'src/vite-env.d.ts',
        '**/*.css',
        'src/api/types.ts',
        '**/index.ts',
        'src/features/calendar/CalendarView.tsx',
        'src/pages/PlaceholderPage.tsx',
        'src/test/**',
        '**/*.test.*',
      ],
      thresholds: { lines: 90 },
    },
  },
});
