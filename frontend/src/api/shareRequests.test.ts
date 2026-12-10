import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { ApiError, configureAuthBridge, resetApiClient } from './client';
import {
  approveShareRequest,
  cancelShareRequest,
  createShareRequest,
  listShareRequests,
  rejectShareRequest,
  stopSharing,
  unsubscribe,
  updateSharedCategories,
} from './shareRequests';
import { callOf, errorResponse, jsonResponse, stubFetch } from '../test/helpers';

let fetchMock: Mock;

const request = { id: 'r 1', status: 'REQUESTED' };

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
  configureAuthBridge({
    getAccessToken: () => 'T1',
    onSession: vi.fn(),
    onSessionLost: vi.fn(),
  });
});

describe('shareRequests API', () => {
  it('PA-09 listShareRequests는 GET /share-requests의 shareRequests를 돌려준다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ shareRequests: [request] }));
    await expect(listShareRequests()).resolves.toEqual([request]);
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/share-requests');
    expect(init?.method ?? 'GET').toBe('GET');
  });

  it('FR-40 createShareRequest는 POST /share-requests에 {loginId, message}를 보낸다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(request, 201));
    await expect(createShareRequest({ loginId: 'userb', message: '안녕' })).resolves.toEqual(
      request,
    );
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/share-requests');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ loginId: 'userb', message: '안녕' });
  });

  it('FR-41 approveShareRequest는 POST …/approve에 {sharedCategoryIds}를 보낸다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(request));
    await approveShareRequest('r 1', ['c1', 'c2']);
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/share-requests/r%201/approve');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ sharedCategoryIds: ['c1', 'c2'] });
  });

  it('FR-41 rejectShareRequest는 POST …/reject를 본문 없이 보낸다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(request));
    await rejectShareRequest('r 1');
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/share-requests/r%201/reject');
    expect(init?.method).toBe('POST');
    expect(init?.body ?? undefined).toBeUndefined();
  });

  it.each([
    ['stopSharing', stopSharing, 'stop'],
    ['unsubscribe', unsubscribe, 'unsubscribe'],
  ])('FR-43 %s는 POST …/%s를 보낸다', async (_name, fn, tail) => {
    fetchMock.mockResolvedValue(jsonResponse(request));
    await expect(fn('r 1')).resolves.toEqual(request);
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe(`/api/v1/share-requests/r%201/${tail}`);
    expect(init?.method).toBe('POST');
  });

  it('BR-17 409 SHARE_REQUEST_DUPLICATE는 ApiError로 던진다', async () => {
    fetchMock.mockResolvedValue(
      errorResponse(409, 'SHARE_REQUEST_DUPLICATE', '이미 요청했습니다.'),
    );
    const err = await createShareRequest({ loginId: 'userb', message: 'x' }).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 409, code: 'SHARE_REQUEST_DUPLICATE' });
  });

  it('FR-40 cancelShareRequest는 POST …/cancel을 본문 없이 보낸다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ...request, status: 'CANCELED' }));
    await expect(cancelShareRequest('r 1')).resolves.toMatchObject({ status: 'CANCELED' });
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/share-requests/r%201/cancel');
    expect(init?.method).toBe('POST');
    expect(init?.body ?? undefined).toBeUndefined();
  });

  it('FR-40 cancelShareRequest 409 SHARE_REQUEST_INVALID_STATE는 ApiError로 던진다', async () => {
    fetchMock.mockResolvedValue(errorResponse(409, 'SHARE_REQUEST_INVALID_STATE', '처리됨'));
    const err = await cancelShareRequest('r1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 409, code: 'SHARE_REQUEST_INVALID_STATE' });
  });

  it('FR-45 updateSharedCategories는 PATCH …에 {sharedCategoryIds}를 보낸다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(request));
    await expect(updateSharedCategories('r 1', ['c1', 'c3'])).resolves.toEqual(request);
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/share-requests/r%201');
    expect(init?.method).toBe('PATCH');
    expect(JSON.parse(String(init?.body))).toEqual({ sharedCategoryIds: ['c1', 'c3'] });
  });

  it('FR-45 updateSharedCategories 404·400은 ApiError로 던진다', async () => {
    fetchMock.mockResolvedValueOnce(errorResponse(404, 'SHARE_REQUEST_NOT_FOUND', '없음'));
    await expect(updateSharedCategories('r1', ['c1'])).rejects.toMatchObject({ status: 404 });
    fetchMock.mockResolvedValueOnce(errorResponse(400, 'SHARE_CATEGORY_INVALID', '잘못'));
    await expect(updateSharedCategories('r1', ['x'])).rejects.toMatchObject({
      code: 'SHARE_CATEGORY_INVALID',
    });
  });
});
