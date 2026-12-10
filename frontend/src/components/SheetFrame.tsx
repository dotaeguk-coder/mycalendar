import type { ReactNode } from 'react';
import { MESSAGES } from '../lib/labels.ts';
import buttons from '../styles/buttons.module.css';
import sheet from '../styles/sheet.module.css';

// 일정 폼·상세 공용 시트 틀(12장). 로딩·오류 화면과 상세 본문에 쓴다.
export function SheetFrame({
  title,
  onClose,
  footer,
  children,
}: {
  title?: string; // 로딩 중에는 생략(h1은 로드 완료 후에만)
  onClose(): void;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={sheet.sheet}>
      <header className={sheet.header}>
        {title ? <h1 className={sheet.title}>{title}</h1> : <span />}
        <button
          type="button"
          className={buttons.icon}
          aria-label={MESSAGES.CLOSE}
          onClick={onClose}
        >
          <span aria-hidden="true">✕</span>
        </button>
      </header>
      <div className={sheet.body}>{children}</div>
      {footer && <footer className={sheet.footer}>{footer}</footer>}
    </section>
  );
}
