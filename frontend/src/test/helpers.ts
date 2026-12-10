import { createElement, type ReactElement } from 'react';
import { render, type RenderResult } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi, type Mock } from 'vitest';
import { ToastProvider } from '../components/Toast';
import { AuthProvider } from '../features/auth';
import type { AuthResponse } from '../api/types';

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function errorResponse(status: number, code: string, message: string): Response {
  return jsonResponse({ error: { code, message } }, status);
}

export function authResponse(token = 'tok-1', displayName = '홍길동'): AuthResponse {
  return { accessToken: token, user: { id: 'u1', loginId: 'hong', displayName } };
}

/** fetch 호출 i번째의 [url, init]. */
export function callOf(fetchMock: Mock, index: number): [string, RequestInit | undefined] {
  const call = fetchMock.mock.calls[index] as [unknown, RequestInit | undefined];
  return [String(call[0]), call[1]];
}

export function headerOf(init: RequestInit | undefined, name: string): string | null {
  return new Headers(init?.headers).get(name);
}

/** 호출된 fetch 중 "METHOD /path"(기본 경로 접두 제거)에 해당하는 것의 init 목록. */
export function callsTo(fetchMock: Mock, route: string): RequestInit[] {
  return fetchMock.mock.calls
    .map((c) => c as [unknown, RequestInit | undefined])
    .filter(([url, init]) => routeKey(String(url), init) === route)
    .map(([, init]) => init ?? {});
}

function routeKey(url: string, init: RequestInit | undefined): string {
  const method = (init?.method ?? 'GET').toUpperCase();
  const path = new URL(url, 'http://localhost').pathname.replace(/^\/api\/v1/, '');
  return `${method} ${path}`;
}

export type RouteHandler = (init: RequestInit | undefined) => Response | Promise<Response>;

/** "METHOD /path" -> 핸들러. 등록되지 않은 요청은 오류(=네트워크 오류로 보임). */
export function routeFetch(fetchMock: Mock, routes: Record<string, RouteHandler>): void {
  fetchMock.mockImplementation(async (input: unknown, init?: RequestInit) => {
    const key = routeKey(String(input), init);
    const handler = routes[key];
    if (!handler) throw new Error(`unmocked fetch: ${key}`);
    return handler(init);
  });
}

export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

export function stubFetch(): Mock {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

export interface RenderOptions {
  route?: string | { pathname: string; search?: string; state?: unknown };
}

export function renderWithProviders(
  ui: ReactElement,
  { route = '/' }: RenderOptions = {},
): RenderResult {
  return render(
    createElement(
      MemoryRouter,
      { initialEntries: [route] },
      createElement(ToastProvider, null, createElement(AuthProvider, null, ui)),
    ),
  );
}
