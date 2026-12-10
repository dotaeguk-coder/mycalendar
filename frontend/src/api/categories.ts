import { apiFetch } from './client.ts';
import type { Category } from './types.ts';

export async function listCategories(signal?: AbortSignal): Promise<Category[]> {
  const body = await apiFetch<{ categories: Category[] }>('/categories', { signal });
  return body.categories;
}

export function createCategory(name: string): Promise<Category> {
  return apiFetch<Category>('/categories', { method: 'POST', body: { name } });
}

export function renameCategory(categoryId: string, name: string): Promise<Category> {
  return apiFetch<Category>(`/categories/${encodeURIComponent(categoryId)}`, {
    method: 'PATCH',
    body: { name },
  });
}

export function deleteCategory(categoryId: string): Promise<void> {
  return apiFetch(`/categories/${encodeURIComponent(categoryId)}`, { method: 'DELETE' });
}
