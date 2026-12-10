import { LANG, LANG_OPTIONS, changeLang } from '../lib/lang.ts';
import type { Lang } from '../lib/lang.ts';
import { MESSAGES } from '../lib/labels.ts';
import form from '../styles/form.module.css';

// 언어 이름은 각 언어 그대로 보여 준다(한국어/English/日本語).
export function LanguageSelect({ onChange = changeLang }: { onChange?: (lang: Lang) => void }) {
  return (
    <label className={form.field}>
      <span>{MESSAGES.LANGUAGE}</span>
      <select
        className={form.input}
        value={LANG}
        onChange={(e) => onChange(e.target.value as Lang)}
      >
        {LANG_OPTIONS.map((o) => (
          <option key={o.value} value={o.value} lang={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
