import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';

const restrictedImports = (patterns) => ({
  'no-restricted-imports': ['error', { patterns }],
});
const calendarLibs = {
  group: ['@fullcalendar/*', 'react-big-calendar*'],
  message: '캘린더 라이브러리는 features/calendar/CalendarView.tsx에서만 import한다(L-15).',
};
const layerLibs = {
  group: ['**/features/**', '**/api/**', '**/pages/**'],
  message: 'components는 features/api/pages를 import하지 않는다(L-11).',
};

export default defineConfig([
  { ignores: ['coverage/**', 'dist/**'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  {
    rules: {
      'no-console': 'error',
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: 'fetch는 api/client.ts에서만 호출한다(L-13).' },
        { name: 'localStorage', message: '토큰 등을 storage에 두지 않는다(L-16).' },
        { name: 'sessionStorage', message: '토큰 등을 storage에 두지 않는다(L-16).' },
      ],
      ...restrictedImports([calendarLibs]),
    },
  },
  {
    files: ['src/components/**'],
    rules: restrictedImports([calendarLibs, layerLibs]),
  },
  { files: ['src/lib/logger.ts'], rules: { 'no-console': 'off' } },
  { files: ['src/api/client.ts'], rules: { 'no-restricted-globals': 'off' } },
  // 언어 설정(비밀 아님)만 localStorage에 둔다. fetch 제한은 유지.
  {
    files: ['src/lib/lang.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: 'fetch는 api/client.ts에서만 호출한다(L-13).' },
      ],
    },
  },
  {
    files: ['**/*.test.{ts,tsx}', 'src/test/**'],
    rules: { 'no-restricted-globals': 'off', 'react-hooks/globals': 'off' },
  },
  {
    files: ['src/features/calendar/CalendarView.tsx'],
    rules: restrictedImports([]),
  },
]);
