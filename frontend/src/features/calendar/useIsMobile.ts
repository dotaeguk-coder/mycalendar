import { useEffect, useState } from 'react';

const QUERY = '(max-width: 767px)';
const match = () => typeof window.matchMedia === 'function' && window.matchMedia(QUERY).matches;

export function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(match);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(QUERY);
    const onChange = (e?: MediaQueryListEvent) => setMobile(e?.matches ?? mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  return mobile;
}
