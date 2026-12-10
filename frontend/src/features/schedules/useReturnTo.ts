import { useLocation } from 'react-router';

// 시트를 연 화면으로 복귀할 경로. 앱 내부 경로('/')만 허용하고 없으면 /calendar.
export function useReturnTo(): string {
  const from = (useLocation().state as { from?: unknown } | null)?.from;
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')
    ? from
    : '/calendar';
}
