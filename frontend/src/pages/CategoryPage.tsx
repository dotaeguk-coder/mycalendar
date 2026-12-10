import { useState } from 'react';
import { createCategory, deleteCategory, renameCategory } from '../api/categories.ts';
import { ApiError } from '../api/client.ts';
import type { Category } from '../api/types.ts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { ErrorState } from '../components/ErrorState.tsx';
import { Skeleton } from '../components/Skeleton.tsx';
import { useToast } from '../components/Toast.tsx';
import { CategoryEditor, useCategories } from '../features/categories/index.ts';
import { MESSAGES, scheduleCountText } from '../lib/labels.ts';
import { logger } from '../lib/logger.ts';
import buttons from '../styles/buttons.module.css';
import styles from './CategoryPage.module.css';

export function CategoryPage() {
  const { status, categories, reload } = useCategories();
  const { showToast } = useToast();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const onAdd = async (name: string) => {
    await createCategory(name);
    showToast(MESSAGES.CATEGORY_ADDED);
    reload();
  };

  const onRename = async (id: string, name: string) => {
    await renameCategory(id, name);
    setEditingId(null);
    showToast(MESSAGES.CATEGORY_RENAMED);
    reload();
  };

  const onConfirmDelete = async () => {
    if (!deleting) return;
    const target = deleting;
    setDeleting(null);
    setMenuId(null);
    setActionError(null);
    try {
      await deleteCategory(target.id);
      showToast(MESSAGES.CATEGORY_DELETED);
    } catch (err) {
      if (err instanceof ApiError) {
        logger.warn('category delete failed', { status: err.status, code: err.code });
        setActionError(err.message);
      } else {
        setActionError(MESSAGES.UNKNOWN_ERROR);
      }
    }
    reload();
  };

  const mine = categories.filter((c) => c.isMine);
  const description = deleting
    ? deleting.isShared
      ? `${MESSAGES.CATEGORY_DELETE_DESC} ${MESSAGES.CATEGORY_DELETE_SHARED}`
      : MESSAGES.CATEGORY_DELETE_DESC
    : undefined;

  return (
    <section className={styles.page}>
      <h1 className={styles.title}>{MESSAGES.MENU_CATEGORIES}</h1>
      <CategoryEditor label={MESSAGES.NEW_CATEGORY} submitLabel={MESSAGES.ADD} onSubmit={onAdd} />
      {actionError && (
        <p className={styles.error} role="alert">
          {actionError}
        </p>
      )}
      {status === 'loading' && <Skeleton />}
      {status === 'error' && <ErrorState onRetry={reload} />}
      {status === 'ready' && (
        <ul className={styles.list} aria-label={MESSAGES.MY_CATEGORIES}>
          {mine.map((c) => {
            const menuDomId = `category-menu-${c.id}`;
            return (
              <li key={c.id} className={styles.row}>
                <span className={styles.icon} aria-hidden="true">
                  {Array.from(c.name)[0]}
                </span>
                {editingId === c.id ? (
                  <CategoryEditor
                    label={MESSAGES.NEW_NAME}
                    initialName={c.name}
                    submitLabel={MESSAGES.SAVE}
                    onSubmit={(name) => onRename(c.id, name)}
                    onCancel={() => setEditingId(null)}
                    autoFocus
                  />
                ) : (
                  <>
                    <span className={styles.name}>{c.name}</span>
                    <span className={styles.count}>{scheduleCountText(c.scheduleCount ?? 0)}</span>
                    {c.isDefault ? (
                      <span className={styles.locked}>
                        <span aria-hidden="true">🔒</span> {MESSAGES.DEFAULT_LOCKED}
                      </span>
                    ) : (
                      <div className={styles.actions}>
                        <button
                          type="button"
                          className={`${buttons.icon} ${styles.more}`}
                          aria-label={`${c.name} ${MESSAGES.MENU}`}
                          aria-expanded={menuId === c.id}
                          aria-controls={menuDomId}
                          onClick={() => setMenuId(menuId === c.id ? null : c.id)}
                        >
                          <span aria-hidden="true">⋯</span>
                        </button>
                        <div
                          id={menuDomId}
                          className={styles.menu}
                          data-open={menuId === c.id ? 'true' : undefined}
                        >
                          <button
                            type="button"
                            className={buttons.outlined}
                            aria-label={`${c.name} ${MESSAGES.RENAME}`}
                            onClick={() => {
                              setMenuId(null);
                              setEditingId(c.id);
                            }}
                          >
                            {MESSAGES.RENAME}
                          </button>
                          <button
                            type="button"
                            className={buttons.danger}
                            aria-label={`${c.name} ${MESSAGES.DELETE}`}
                            onClick={() => setDeleting(c)}
                          >
                            {MESSAGES.DELETE}
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={MESSAGES.CATEGORY_DELETE_TITLE}
        description={description}
        confirmLabel={MESSAGES.DELETE}
        danger
        onConfirm={onConfirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </section>
  );
}
