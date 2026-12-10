import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { ApiError, configureAuthBridge, resetApiClient } from './client';
import { createCategory, deleteCategory, listCategories, renameCategory } from './categories';
import { callOf, errorResponse, jsonResponse, stubFetch } from '../test/helpers';
import type { Category } from './types';

let fetchMock: Mock;

const category: Category = {
  id: 'c 1',
  name: '업무',
  isDefault: false,
  isMine: true,
  owner: { id: 'u1', displayName: '홍길동' },
  scheduleCount: 2,
  isShared: false,
};

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
  configureAuthBridge({
    getAccessToken: () => 'T1',
    onSession: vi.fn(),
    onSessionLost: vi.fn(),
  });
});

describe('FR-02 categories API', () => {
  it('FR-02 listCategories는 GET /categories 응답의 categories 배열을 돌려준다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ categories: [category] }));
    await expect(listCategories()).resolves.toEqual([category]);
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/categories');
    expect(init?.method ?? 'GET').toBe('GET');
  });

  it('FR-02 createCategory는 POST /categories에 {name}을 보낸다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(category, 201));
    await expect(createCategory('운동')).resolves.toEqual(category);
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/categories');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ name: '운동' });
  });

  it('FR-02 renameCategory는 PATCH /categories/{id}에 {name}을 보낸다', async () => {
    fetchMock.mockResolvedValue(jsonResponse(category));
    await renameCategory('c 1', '헬스');
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/categories/c%201');
    expect(init?.method).toBe('PATCH');
    expect(JSON.parse(String(init?.body))).toEqual({ name: '헬스' });
  });

  it('FR-02 deleteCategory는 DELETE /categories/{id}를 보내고 204면 undefined를 돌려준다', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(deleteCategory('c1')).resolves.toBeUndefined();
    const [url, init] = callOf(fetchMock, 0);
    expect(url).toBe('/api/v1/categories/c1');
    expect(init?.method).toBe('DELETE');
  });

  it('BR-04 409 CATEGORY_NAME_TAKEN은 code·message가 담긴 ApiError로 던진다', async () => {
    fetchMock.mockResolvedValue(errorResponse(409, 'CATEGORY_NAME_TAKEN', '이미 있는 이름입니다.'));
    const err = await createCategory('업무').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({
      status: 409,
      code: 'CATEGORY_NAME_TAKEN',
      message: '이미 있는 이름입니다.',
    });
  });
});
