export type Lang = 'ko' | 'en' | 'ja';

export const LANG_OPTIONS: readonly { value: Lang; label: string }[] = [
  { value: 'ko', label: '한국어' },
  { value: 'en', label: 'English' },
  { value: 'ja', label: '日本語' },
];

const STORAGE_KEY = 'lang';

// 저장된 선택이 없으면 한국어(기본 언어)
export function readLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return LANG_OPTIONS.some((o) => o.value === saved) ? (saved as Lang) : 'ko';
  } catch {
    return 'ko';
  }
}

export const LANG: Lang = readLang();

// 문구가 모듈 로드 시점에 정해지므로 새로고침으로 반영한다(로그인은 Refresh 쿠키로 유지).
export function changeLang(next: Lang): void {
  localStorage.setItem(STORAGE_KEY, next);
  window.location.reload();
}
