import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType } from 'react';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { resetApiClient } from '../api/client';
import {
  authResponse,
  callsTo,
  deferred,
  errorResponse,
  jsonResponse,
  renderWithProviders,
  routeFetch,
  stubFetch,
} from '../test/helpers';
import { logger } from '../lib/logger';
import * as loginModule from './LoginPage';

// 계약서가 named/default를 정하지 않아 둘 다 허용한다.
const LoginPage = ((loginModule as Record<string, unknown>).LoginPage ??
  (loginModule as Record<string, unknown>).default) as ComponentType;

let fetchMock: Mock;

function ui() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<p>signup page</p>} />
      <Route path="/list" element={<p>list page</p>} />
      <Route path="/calendar" element={<p>calendar page</p>} />
    </Routes>
  );
}

const refresh401 = () => errorResponse(401, 'AUTH_REFRESH_INVALID', '만료');

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
});

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText(/아이디/), 'hong');
  await user.type(screen.getByLabelText(/비밀번호/), 'pw-1234!');
}

describe('WF-01 로그인 화면', () => {
  it('SC-02 R5 state.notice가 true면 "다시 로그인해 주세요"를 안내한다', async () => {
    routeFetch(fetchMock, { 'POST /auth/refresh': refresh401 });
    renderWithProviders(ui(), { route: { pathname: '/login', state: { notice: true } } });
    expect(await screen.findByText('다시 로그인해 주세요')).toBeInTheDocument();
  });

  it('SC-01 E3 직접 /login을 방문하면 안내를 띄우지 않는다', async () => {
    routeFetch(fetchMock, { 'POST /auth/refresh': refresh401 });
    renderWithProviders(ui(), { route: '/login' });
    await screen.findByLabelText(/아이디/);
    expect(screen.queryByText('다시 로그인해 주세요')).not.toBeInTheDocument();
  });

  it('WF-01 회원가입 링크는 /signup이다', async () => {
    routeFetch(fetchMock, { 'POST /auth/refresh': refresh401 });
    renderWithProviders(ui(), { route: '/login' });
    await screen.findByLabelText(/아이디/);
    expect(screen.getByRole('link', { name: /회원가입/ })).toHaveAttribute('href', '/signup');
  });

  it('SC-01 R4 로그인 성공이면 state.from으로 이동한다', async () => {
    const user = userEvent.setup();
    routeFetch(fetchMock, {
      'POST /auth/refresh': refresh401,
      'POST /auth/login': () => jsonResponse(authResponse('T1')),
    });
    renderWithProviders(ui(), {
      route: { pathname: '/login', state: { from: '/list', notice: true } },
    });
    await fill(user);
    await user.click(screen.getByRole('button', { name: '로그인' }));
    expect(await screen.findByText('list page')).toBeInTheDocument();
    const [login] = callsTo(fetchMock, 'POST /auth/login');
    expect(JSON.parse(String(login.body))).toEqual({ loginId: 'hong', password: 'pw-1234!' });
  });

  it('SC-01 R4 from이 없으면 /calendar로 이동한다', async () => {
    const user = userEvent.setup();
    routeFetch(fetchMock, {
      'POST /auth/refresh': refresh401,
      'POST /auth/login': () => jsonResponse(authResponse('T1')),
    });
    renderWithProviders(ui(), { route: '/login' });
    await fill(user);
    await user.click(screen.getByRole('button', { name: '로그인' }));
    expect(await screen.findByText('calendar page')).toBeInTheDocument();
  });

  it('SC-01 E1 로그인 실패면 서버 메시지를 보여 주고 입력값을 유지한다', async () => {
    const user = userEvent.setup();
    routeFetch(fetchMock, {
      'POST /auth/refresh': refresh401,
      'POST /auth/login': () =>
        errorResponse(401, 'AUTH_INVALID_CREDENTIALS', '아이디 또는 비밀번호가 올바르지 않습니다.'),
    });
    renderWithProviders(ui(), { route: '/login' });
    await fill(user);
    await user.click(screen.getByRole('button', { name: '로그인' }));
    expect(
      await screen.findByText('아이디 또는 비밀번호가 올바르지 않습니다.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/아이디/)).toHaveValue('hong');
    expect(screen.getByLabelText(/비밀번호/)).toHaveValue('pw-1234!');
    expect(screen.getByRole('button', { name: '로그인' })).toBeEnabled();
    expect(screen.queryByText('list page')).not.toBeInTheDocument();
  });

  it('SC-02 E1 6번째 시도의 429는 제한 문구를 role=alert로 보이고 입력·버튼을 유지한다', async () => {
    const user = userEvent.setup();
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const message = '로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.';
    routeFetch(fetchMock, {
      'POST /auth/refresh': refresh401,
      'POST /auth/login': () => errorResponse(429, 'AUTH_TOO_MANY_ATTEMPTS', message),
    });
    renderWithProviders(ui(), { route: '/login' });
    await fill(user);
    await user.click(screen.getByRole('button', { name: '로그인' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByLabelText(/아이디/)).toHaveValue('hong');
    expect(screen.getByRole('button', { name: '로그인' })).toBeEnabled();
    expect(screen.queryByText('list page')).not.toBeInTheDocument();
    expect(warn).toHaveBeenCalledWith(
      'login failed',
      expect.objectContaining({ status: 429, code: 'AUTH_TOO_MANY_ATTEMPTS' }),
    );
    // 아이디·메시지는 로그에 남기지 않는다
    expect(JSON.stringify(warn.mock.calls)).not.toContain('hong');
    expect(JSON.stringify(warn.mock.calls)).not.toContain(message);
  });

  it('SC-01 E1 네트워크 오류면 연결 실패 메시지를 보여 준다', async () => {
    const user = userEvent.setup();
    routeFetch(fetchMock, {
      'POST /auth/refresh': refresh401,
      'POST /auth/login': () => {
        throw new TypeError('Failed to fetch');
      },
    });
    renderWithProviders(ui(), { route: '/login' });
    await fill(user);
    await user.click(screen.getByRole('button', { name: '로그인' }));
    expect(await screen.findByText('서버에 연결할 수 없습니다.')).toBeInTheDocument();
  });

  it('WF-01 제출 중에는 버튼이 비활성이고 끝나면 이동한다', async () => {
    const user = userEvent.setup();
    const gate = deferred<Response>();
    routeFetch(fetchMock, {
      'POST /auth/refresh': refresh401,
      'POST /auth/login': () => gate.promise,
    });
    renderWithProviders(ui(), { route: '/login' });
    await fill(user);
    await user.click(screen.getByRole('button', { name: '로그인' }));
    await waitFor(() => expect(screen.getByRole('button', { name: /로그인/ })).toBeDisabled());
    gate.resolve(jsonResponse(authResponse('T1')));
    expect(await screen.findByText('calendar page')).toBeInTheDocument();
  });

  it('AA-02 이미 로그인된 상태로 /login에 오면 /calendar로 이동한다', async () => {
    routeFetch(fetchMock, { 'POST /auth/refresh': () => jsonResponse(authResponse('T0')) });
    renderWithProviders(ui(), { route: '/login' });
    expect(await screen.findByText('calendar page')).toBeInTheDocument();
  });
});
