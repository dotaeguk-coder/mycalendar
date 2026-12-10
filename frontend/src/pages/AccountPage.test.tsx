import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType } from 'react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { resetApiClient } from '../api/client';
import { ToastProvider } from '../components/Toast';
import { AuthProvider, ProtectedRoute } from '../features/auth';
import {
  authResponse,
  callsTo,
  errorResponse,
  jsonResponse,
  renderWithProviders,
  routeFetch,
  stubFetch,
} from '../test/helpers';
import { logger } from '../lib/logger';
import { AccountPage } from './AccountPage';
import * as loginModule from './LoginPage';

// LoginPage의 export 형태에 의존하지 않는다.
const LoginPage = ((loginModule as Record<string, unknown>).LoginPage ??
  (loginModule as Record<string, unknown>).default) as ComponentType;

let fetchMock: Mock;

function BackButton() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => void navigate(-1)}>
      테스트 뒤로
    </button>
  );
}

function routes() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <>
            <LoginPage />
            <BackButton />
          </>
        }
      />
      <Route element={<ProtectedRoute />}>
        <Route path="/account" element={<AccountPage />} />
        <Route path="/calendar" element={<p>calendar page</p>} />
      </Route>
    </Routes>
  );
}

const logoutButton = () => screen.getByRole('button', { name: '로그아웃' });

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
});

describe('WF-12 계정 화면', () => {
  it('WF-12 표시 이름과 로그인 아이디를 보여 준다', async () => {
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => jsonResponse(authResponse('T0', '김철수')),
    });
    renderWithProviders(routes(), { route: '/account' });
    expect(await screen.findByRole('heading', { name: '계정' })).toBeInTheDocument();
    expect(screen.getByText('표시 이름').nextElementSibling).toHaveTextContent('김철수');
    expect(screen.getByText('아이디').nextElementSibling).toHaveTextContent('hong');
  });

  it('SC-02 R4 로그아웃을 누르면 확인 없이 logout API를 호출하고 로그인 화면으로 이동한다', async () => {
    const user = userEvent.setup();
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => jsonResponse(authResponse('T0')),
      'POST /auth/logout': () => new Response(null, { status: 204 }),
    });
    renderWithProviders(routes(), { route: '/account' });
    await screen.findByRole('heading', { name: '계정' });
    await user.click(logoutButton());
    expect(await screen.findByLabelText(/아이디/)).toBeInTheDocument();
    expect(callsTo(fetchMock, 'POST /auth/logout')).toHaveLength(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('다시 로그인해 주세요')).not.toBeInTheDocument();
  });

  it('SC-02 R4 로그아웃 후 뒤로 가기로 보호 화면에 들어가지 못한다', async () => {
    const user = userEvent.setup();
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => jsonResponse(authResponse('T0')),
      'POST /auth/logout': () => new Response(null, { status: 204 }),
    });
    render(
      <MemoryRouter initialEntries={['/calendar', '/account']} initialIndex={1}>
        <ToastProvider>
          <AuthProvider>{routes()}</AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { name: '계정' });
    await user.click(logoutButton());
    await screen.findByLabelText(/아이디/);

    await user.click(screen.getByRole('button', { name: '테스트 뒤로' }));
    await waitFor(() => expect(screen.getByLabelText(/아이디/)).toBeInTheDocument());
    expect(screen.queryByText('calendar page')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '계정' })).not.toBeInTheDocument();
    expect(screen.queryByText('다시 로그인해 주세요')).not.toBeInTheDocument();
  });

  it('FR-01 로그아웃 API가 실패해도 로그인 화면으로 이동한다', async () => {
    const user = userEvent.setup();
    routeFetch(fetchMock, {
      'POST /auth/refresh': () => jsonResponse(authResponse('T0')),
      'POST /auth/logout': () => errorResponse(500, 'INTERNAL_ERROR', '서버 오류'),
    });
    renderWithProviders(routes(), { route: '/account' });
    await screen.findByRole('heading', { name: '계정' });
    await user.click(logoutButton());
    expect(await screen.findByLabelText(/아이디/)).toBeInTheDocument();
    expect(callsTo(fetchMock, 'POST /auth/logout')).toHaveLength(1);
  });
});

describe('FE-15 회원 탈퇴', () => {
  const openDialog = async (user: ReturnType<typeof userEvent.setup>) => {
    await screen.findByRole('heading', { name: '계정' });
    await user.click(screen.getByRole('button', { name: '회원 탈퇴' }));
    return screen.getByRole('dialog', { name: '회원 탈퇴할까요?' });
  };
  const submit = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: '탈퇴' });
  const base = {
    'POST /auth/refresh': () => jsonResponse(authResponse('T0')),
  };

  it('SC-19 위험 영역에 회원 탈퇴 버튼이 있고 눌러야 대화상자가 열린다', async () => {
    const user = userEvent.setup();
    routeFetch(fetchMock, base);
    renderWithProviders(routes(), { route: '/account' });
    await screen.findByRole('heading', { name: '계정' });
    expect(screen.getByRole('heading', { name: '위험 영역' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const dialog = await openDialog(user);
    expect(dialog).toHaveTextContent(
      '모든 일정과 카테고리가 삭제되고 모든 공유가 종료됩니다. 되돌릴 수 없습니다.',
    );
    expect(submit(dialog)).toBeDisabled();
  });

  it('SC-19 아이디가 일치하기 전에는 탈퇴 버튼이 비활성이고 API를 호출하지 않는다', async () => {
    const user = userEvent.setup();
    routeFetch(fetchMock, base);
    renderWithProviders(routes(), { route: '/account' });
    const dialog = await openDialog(user);
    const input = within(dialog).getByLabelText('확인을 위해 아이디를 입력해 주세요');
    await user.type(input, 'hon');
    expect(submit(dialog)).toBeDisabled();
    await user.click(submit(dialog));
    expect(callsTo(fetchMock, 'DELETE /account')).toHaveLength(0);
  });

  it('SC-19 대소문자가 다르거나 공백이 붙으면 비활성이다', async () => {
    const user = userEvent.setup();
    routeFetch(fetchMock, base);
    renderWithProviders(routes(), { route: '/account' });
    const dialog = await openDialog(user);
    const input = within(dialog).getByLabelText('확인을 위해 아이디를 입력해 주세요');
    await user.type(input, 'HONG');
    expect(submit(dialog)).toBeDisabled();
    await user.clear(input);
    await user.type(input, 'hong ');
    expect(submit(dialog)).toBeDisabled();
    await user.clear(input);
    await user.type(input, 'hong');
    expect(submit(dialog)).toBeEnabled();
  });

  it('SC-19 아이디를 입력하고 탈퇴하면 DELETE /account 후 /login으로 이동한다(안내 없음)', async () => {
    const user = userEvent.setup();
    const info = vi.spyOn(logger, 'info').mockImplementation(() => undefined);
    routeFetch(fetchMock, {
      ...base,
      'DELETE /account': () => new Response(null, { status: 204 }),
    });
    renderWithProviders(routes(), { route: '/account' });
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText('확인을 위해 아이디를 입력해 주세요'), 'hong');
    await user.click(submit(dialog));
    expect(await screen.findByLabelText(/아이디/)).toBeInTheDocument();
    expect(callsTo(fetchMock, 'DELETE /account')).toHaveLength(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('다시 로그인해 주세요')).not.toBeInTheDocument();
    expect(info.mock.calls.map((c) => c[0])).toContain('account withdrawn');
  });

  it('SC-19 취소하면 대화상자만 닫히고 호출하지 않는다', async () => {
    const user = userEvent.setup();
    routeFetch(fetchMock, base);
    renderWithProviders(routes(), { route: '/account' });
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole('button', { name: '취소' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(callsTo(fetchMock, 'DELETE /account')).toHaveLength(0);
    expect(screen.getByRole('heading', { name: '계정' })).toBeInTheDocument();
  });

  it('SC-19 서버 오류면 대화상자를 닫고 role=alert로 서버 메시지를 보인 채 계정 화면에 머문다', async () => {
    const user = userEvent.setup();
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    routeFetch(fetchMock, {
      ...base,
      'DELETE /account': () => errorResponse(500, 'INTERNAL_ERROR', '탈퇴 처리에 실패했습니다.'),
    });
    renderWithProviders(routes(), { route: '/account' });
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText('확인을 위해 아이디를 입력해 주세요'), 'hong');
    await user.click(submit(dialog));
    expect(await screen.findByRole('alert')).toHaveTextContent('탈퇴 처리에 실패했습니다.');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '계정' })).toBeInTheDocument();
    expect(warn).toHaveBeenCalledWith(
      'account withdraw failed',
      expect.objectContaining({ status: 500, code: 'INTERNAL_ERROR' }),
    );
  });

  it('SC-19 네트워크 오류도 alert로 알리고 다시 열면 입력이 비어 있다', async () => {
    const user = userEvent.setup();
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    routeFetch(fetchMock, {
      ...base,
      'DELETE /account': () => {
        throw new TypeError('network');
      },
    });
    renderWithProviders(routes(), { route: '/account' });
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText('확인을 위해 아이디를 입력해 주세요'), 'hong');
    await user.click(submit(dialog));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '회원 탈퇴' }));
    const again = screen.getByRole('dialog', { name: '회원 탈퇴할까요?' });
    expect(within(again).getByLabelText('확인을 위해 아이디를 입력해 주세요')).toHaveValue('');
    expect(submit(again)).toBeDisabled();
  });
});
