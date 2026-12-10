import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { MESSAGES, receivedBadgeLabel } from '../lib/labels.ts';
import styles from './Layout.module.css';

export interface LayoutProps {
  userName: string;
  receivedRequestCount: number;
  onLogout: () => void;
  children: ReactNode;
}

const MENUS = [
  { to: '/calendar', label: MESSAGES.MENU_CALENDAR },
  { to: '/list', label: MESSAGES.MENU_LIST },
  { to: '/sharing', label: MESSAGES.MENU_SHARING },
  { to: '/categories', label: MESSAGES.MENU_CATEGORIES },
] as const;

export function Layout({ userName, receivedRequestCount, onLogout, children }: LayoutProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  return (
    <div className={styles.layout}>
      <header className={styles.topbar}>
        <Link to="/calendar" className={styles.logo}>
          MyCalendar
        </Link>
        <nav className={styles.nav} aria-label={MESSAGES.MAIN_MENU}>
          <ul className={styles.menus}>
            {MENUS.map(({ to, label }) => (
              <li key={to} className={styles.menuItem}>
                <NavLink to={to} className={styles.menuLink}>
                  {label}
                  {to === '/sharing' && receivedRequestCount > 0 && (
                    <span
                      className={styles.badge}
                      aria-label={receivedBadgeLabel(receivedRequestCount)}
                    >
                      {receivedRequestCount}
                    </span>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className={styles.user} ref={wrapRef}>
          <button
            type="button"
            className={styles.userButton}
            aria-haspopup="true"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span className={styles.userName}>{userName}</span>
            <span aria-hidden="true">▾</span>
          </button>
          {menuOpen && (
            <ul id={menuId} className={styles.dropdown} aria-label={MESSAGES.USER_MENU}>
              <li>
                <Link
                  to="/account"
                  className={styles.dropdownItem}
                  onClick={() => setMenuOpen(false)}
                >
                  {MESSAGES.ACCOUNT}
                </Link>
              </li>
              <li>
                <button type="button" className={styles.dropdownItem} onClick={onLogout}>
                  {MESSAGES.LOGOUT}
                </button>
              </li>
            </ul>
          )}
        </div>
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  );
}
