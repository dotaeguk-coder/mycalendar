import { apiFetch } from './client.ts';
import type { ShareRequest, ShareRequestCreateRequest } from './types.ts';

const path = (id: string, action: string) => `/share-requests/${encodeURIComponent(id)}/${action}`;

export async function listShareRequests(signal?: AbortSignal): Promise<ShareRequest[]> {
  const body = await apiFetch<{ shareRequests: ShareRequest[] }>('/share-requests', { signal });
  return body.shareRequests;
}

export function createShareRequest(input: ShareRequestCreateRequest): Promise<ShareRequest> {
  return apiFetch<ShareRequest>('/share-requests', { method: 'POST', body: input });
}

export function approveShareRequest(
  id: string,
  sharedCategoryIds: string[],
): Promise<ShareRequest> {
  return apiFetch<ShareRequest>(path(id, 'approve'), {
    method: 'POST',
    body: { sharedCategoryIds },
  });
}

export function cancelShareRequest(id: string): Promise<ShareRequest> {
  return apiFetch<ShareRequest>(path(id, 'cancel'), { method: 'POST' });
}

export function updateSharedCategories(
  id: string,
  sharedCategoryIds: string[],
): Promise<ShareRequest> {
  return apiFetch<ShareRequest>(`/share-requests/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { sharedCategoryIds },
  });
}

export function rejectShareRequest(id: string): Promise<ShareRequest> {
  return apiFetch<ShareRequest>(path(id, 'reject'), { method: 'POST' });
}

export function stopSharing(id: string): Promise<ShareRequest> {
  return apiFetch<ShareRequest>(path(id, 'stop'), { method: 'POST' });
}

export function unsubscribe(id: string): Promise<ShareRequest> {
  return apiFetch<ShareRequest>(path(id, 'unsubscribe'), { method: 'POST' });
}
