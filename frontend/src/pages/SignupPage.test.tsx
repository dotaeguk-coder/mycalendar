import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import * as authApi from '../api/auth';
import { apiFetch, resetApiClient } from '../api/client';
import { ProtectedRoute } from '../features/auth';
import {
  authResponse,
  callsTo,
  deferred,
  errorResponse,
  headerOf,
  jsonResponse,
  renderWithProviders,
  routeFetch,
  stubFetch,
} from '../test/helpers';
import { SignupPage } from './SignupPage';

// 비-ApiError 예외를 만들기 위해 signup만 감싼다. 기본 동작은 원본 그대로다.
vi.mock('../api/auth', async (importOriginal) => {
  const original = await importOriginal<typeof import('../api/auth')>();
  return { ...original, signup: vi.fn(original.signup) };
});

let fetchMock: Mock;

function ui() {
  return (
    <Routes>
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/login" element={<p>login page</p>} />
      <Route element={<ProtectedRoute />}>
        <Route path="/calendar" element={<p>calendar page</p>} />
      </Route>
    </Routes>
  );
}

const refresh401 = () => errorResponse(401, 'AUTH_REFRESH_INVALID', '만료');
const signupUrl = 'POST /auth/signup';

beforeEach(() => {
  resetApiClient();
  fetchMock = stubFetch();
});

interface Values {
  loginId: string;
  password: string;
  passwordConfirm: string;
  displayName: string;
}
const valid: Values = {
  loginId: 'user01',
  password: 'password1',
  passwordConfirm: 'password1',
  displayName: '홍길동',
};

const field = (name: string) => screen.getByLabelText(name, { exact: true });
const submitButton = () => screen.getByRole('button', { name: /^가입/ });

async function renderSignup(signupHandler?: () => Response | Promise<Response>) {
  routeFetch(fetchMock, {
    'POST /auth/refresh': refresh401,
    ...(signupHandler ? { [signupUrl]: signupHandler } : {}),
  });
  renderWithProviders(ui(), { route: '/signup' });
  await screen.findByRole('heading', { name: '회원가입' });
}

async function fill(user: ReturnType<typeof userEvent.setup>, over: Partial<Values> = {}) {
  const v = { ...valid, ...over };
  const entries: [string, string][] = [
    ['아이디', v.loginId],
    ['비밀번호', v.password],
    ['비밀번호 확인', v.passwordConfirm],
    ['표시 이름', v.displayName],
  ];
  for (const [label, value] of entries) {
    if (value) await user.type(field(label), value);
  }
}

async function submit(user: ReturnType<typeof userEvent.setup>, over: Partial<Values> = {}) {
  await fill(user, over);
  await user.click(submitButton());
}

describe('WF-02 회원가입 화면', () => {
  it('WF-02 아이디·비밀번호·비밀번호 확인·표시 이름 입력과 형식 안내를 보여 준다', async () => {
    await renderSignup();
    expect(field('아이디')).toHaveAccessibleDescription('영문·숫자 4~20자');
    expect(field('비밀번호')).toHaveAccessibleDescription('8자 이상');
    expect(field('비밀번호 확인')).not.toHaveAccessibleDescription();
    expect(field('표시 이름')).toHaveAccessibleDescription('1~20자');
    expect(field('비밀번호')).toHaveAttribute('type', 'password');
    expect(field('비밀번호 확인')).toHaveAttribute('type', 'password');
    expect(field('아이디')).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(submitButton()).toBeEnabled();
  });

  it('WF-02 로그인 링크는 /login이다', async () => {
    await renderSignup();
    expect(screen.getByRole('link', { name: '로그인' })).toHaveAttribute('href', '/login');
  });

  it('SC-01 R5 가입에 성공하면 로그인 화면 없이 캘린더로 이동하고 보호 API가 401 없이 성공한다', async () => {
    const user = userEvent.setup();
    routeFetch(fetchMock, {
      'POST /auth/refresh': refresh401,
      [signupUrl]: () => jsonResponse(authResponse('T1'), 201),
      'GET /categories': (init) =>
        headerOf(init, 'Authorization') === 'Bearer T1'
          ? jsonResponse([])
          : errorResponse(401, 'AUTH_REQUIRED', '인증 필요'),
    });
    renderWithProviders(ui(), { route: '/signup' });
    await screen.findByRole('heading', { name: '회원가입' });
    await submit(user);
    expect(await screen.findByText('calendar page')).toBeInTheDocument();
    expect(screen.queryByText('login page')).not.toBeInTheDocument();

    const [req] = callsTo(fetchMock, signupUrl);
    expect(JSON.parse(String(req.body))).toEqual({
      loginId: 'user01',
      password: 'password1',
      displayName: '홍길동',
    });
    expect(callsTo(fetchMock, 'POST /auth/refresh')).toHaveLength(1);

    await expect(apiFetch('/categories')).resolves.toEqual([]);
    expect(callsTo(fetchMock, 'POST /auth/refresh')).toHaveLength(1);
  });

  it('WF-02 제출 중에는 가입 버튼이 비활성이고 이름이 "가입 중…"이다', async () => {
    const user = userEvent.setup();
    const gate = deferred<Response>();
    await renderSignup(() => gate.promise);
    await submit(user);
    await waitFor(() => expect(submitButton()).toBeDisabled());
    expect(submitButton()).toHaveAccessibleName('가입 중…');
    gate.resolve(jsonResponse(authResponse('T1'), 201));
    expect(await screen.findByText('calendar page')).toBeInTheDocument();
  });

  it('SC-01 E1 중복 아이디(409)면 아이디 아래에 서버 문구를 보여 주고 입력값을 유지한다', async () => {
    const user = userEvent.setup();
    await renderSignup(() =>
      errorResponse(409, 'USER_LOGIN_ID_TAKEN', '이미 사용 중인 아이디입니다.'),
    );
    await submit(user);
    await waitFor(() =>
      expect(field('아이디')).toHaveAccessibleDescription(
        expect.stringContaining('이미 사용 중인 아이디입니다.'),
      ),
    );
    expect(field('아이디')).toHaveAttribute('aria-invalid', 'true');
    expect(field('아이디')).toHaveFocus();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(field('아이디')).toHaveValue('user01');
    expect(field('비밀번호')).toHaveValue('password1');
    expect(field('비밀번호 확인')).toHaveValue('password1');
    expect(field('표시 이름')).toHaveValue('홍길동');
    expect(submitButton()).toBeEnabled();
    expect(screen.queryByText('calendar page')).not.toBeInTheDocument();
  });

  it.each(['abc', 'user_a', 'a'.repeat(21)])(
    'SC-01 E2 아이디 형식이 틀리면(%s) 요청 없이 아이디 인라인 오류를 보여 준다',
    async (loginId) => {
      const user = userEvent.setup();
      await renderSignup();
      await submit(user, { loginId });
      const msg = '로그인 아이디는 영문·숫자 4~20자여야 합니다.';
      expect(field('아이디')).toHaveAccessibleDescription(expect.stringContaining(msg));
      expect(field('아이디')).toHaveAttribute('aria-invalid', 'true');
      expect(field('아이디')).toHaveFocus();
      expect(callsTo(fetchMock, signupUrl)).toHaveLength(0);
    },
  );

  it('SC-01 E2 비밀번호가 7자면 비밀번호 인라인 오류를 보여 준다', async () => {
    const user = userEvent.setup();
    await renderSignup();
    await submit(user, { password: 'pass123', passwordConfirm: 'pass123' });
    expect(field('비밀번호')).toHaveAccessibleDescription(
      expect.stringContaining('비밀번호는 8자 이상이어야 합니다.'),
    );
    expect(field('비밀번호')).toHaveAttribute('aria-invalid', 'true');
    expect(field('비밀번호')).toHaveFocus();
    expect(callsTo(fetchMock, signupUrl)).toHaveLength(0);
  });

  it('WF-02 비밀번호 확인이 다르면 비밀번호 확인 인라인 오류를 보여 준다', async () => {
    const user = userEvent.setup();
    await renderSignup();
    await submit(user, { passwordConfirm: 'password2' });
    expect(field('비밀번호 확인')).toHaveAccessibleDescription('비밀번호가 일치하지 않습니다.');
    expect(field('비밀번호 확인')).toHaveAttribute('aria-invalid', 'true');
    expect(field('비밀번호 확인')).toHaveFocus();
    expect(callsTo(fetchMock, signupUrl)).toHaveLength(0);
  });

  it('BR-48 표시 이름이 비었으면 인라인 오류를 보여 준다', async () => {
    const user = userEvent.setup();
    await renderSignup();
    await submit(user, { displayName: '' });
    expect(field('표시 이름')).toHaveAccessibleDescription(
      expect.stringContaining('표시 이름을 입력해 주세요.'),
    );
    expect(field('표시 이름')).toHaveAttribute('aria-invalid', 'true');
    expect(field('표시 이름')).toHaveFocus();
    expect(callsTo(fetchMock, signupUrl)).toHaveLength(0);
  });

  it('BR-48 표시 이름이 21자면 인라인 오류를 보여 주고 21자가 입력값에 남는다', async () => {
    const user = userEvent.setup();
    const name = '가'.repeat(21);
    await renderSignup();
    await submit(user, { displayName: name });
    expect(field('표시 이름')).toHaveAccessibleDescription(
      expect.stringContaining('표시 이름은 20자 이내여야 합니다.'),
    );
    expect(field('표시 이름')).toHaveValue(name);
    expect(callsTo(fetchMock, signupUrl)).toHaveLength(0);
  });

  it.each([
    { loginId: 'abcd', password: '12345678', displayName: 'a' },
    { loginId: 'a'.repeat(20), password: '12345678', displayName: '가'.repeat(20) },
  ])(
    'BR-48 경계값(아이디 4자·20자, 비밀번호 8자, 표시 이름 1자·20자)은 통과해 가입 요청을 보낸다 %#',
    async ({ loginId, password, displayName }) => {
      const user = userEvent.setup();
      await renderSignup(() => jsonResponse(authResponse('T1'), 201));
      await submit(user, { loginId, password, passwordConfirm: password, displayName });
      expect(await screen.findByText('calendar page')).toBeInTheDocument();
      const [req] = callsTo(fetchMock, signupUrl);
      expect(JSON.parse(String(req.body))).toEqual({ loginId, password, displayName });
    },
  );

  it('SC-01 E2 여러 필드가 틀리면 모두 인라인으로 보여 주고 첫 오류 필드에 포커스한다', async () => {
    const user = userEvent.setup();
    await renderSignup();
    await submit(user, {
      loginId: 'abc',
      password: 'short',
      passwordConfirm: 'other',
      displayName: '',
    });
    for (const label of ['아이디', '비밀번호', '비밀번호 확인', '표시 이름']) {
      expect(field(label)).toHaveAttribute('aria-invalid', 'true');
    }
    expect(field('아이디')).toHaveFocus();
    expect(callsTo(fetchMock, signupUrl)).toHaveLength(0);
  });

  it('NFR-08 서버 VALIDATION_ERROR는 폼 경고(role=alert)로 서버 문구를 보여 주고 입력값을 유지한다', async () => {
    const user = userEvent.setup();
    await renderSignup(() => errorResponse(400, 'VALIDATION_ERROR', '서버가 거부한 입력입니다.'));
    await submit(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('서버가 거부한 입력입니다.');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(field('아이디')).not.toHaveAttribute('aria-invalid');
    expect(field('아이디')).toHaveValue('user01');
    expect(field('표시 이름')).toHaveValue('홍길동');
    expect(submitButton()).toBeEnabled();
  });

  it('WF-13 네트워크 오류면 "서버에 연결할 수 없습니다."를 보여 주고 입력값을 유지한다', async () => {
    const user = userEvent.setup();
    await renderSignup(() => {
      throw new TypeError('Failed to fetch');
    });
    await submit(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('서버에 연결할 수 없습니다.');
    expect(field('아이디')).toHaveValue('user01');
    expect(field('비밀번호')).toHaveValue('password1');
    expect(submitButton()).toBeEnabled();
  });

  it('WF-02 서버 500이면 폼 경고로 서버 문구를 보여 준다', async () => {
    const user = userEvent.setup();
    await renderSignup(() => errorResponse(500, 'INTERNAL_ERROR', '서버 오류입니다.'));
    await submit(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('서버 오류입니다.');
  });

  it('WF-13 ApiError가 아닌 예외면 알 수 없는 오류 문구를 보여 준다', async () => {
    const user = userEvent.setup();
    vi.mocked(authApi.signup).mockRejectedValueOnce(new Error('boom'));
    await renderSignup();
    await submit(user);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.',
    );
    expect(submitButton()).toBeEnabled();
  });

  it('WF-02 오류를 고쳐 다시 제출하면 이전 인라인 오류가 사라진다', async () => {
    const user = userEvent.setup();
    await renderSignup(() => errorResponse(500, 'INTERNAL_ERROR', '서버 오류입니다.'));
    await submit(user, { loginId: 'abc' });
    expect(field('아이디')).toHaveAttribute('aria-invalid', 'true');

    await user.clear(field('아이디'));
    await user.type(field('아이디'), 'user01');
    await user.click(submitButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('서버 오류입니다.');
    expect(field('아이디')).not.toHaveAttribute('aria-invalid');
    expect(field('아이디')).toHaveAccessibleDescription('영문·숫자 4~20자');
  });

  it('AA-02 이미 로그인된 상태로 /signup에 오면 /calendar로 이동한다', async () => {
    routeFetch(fetchMock, { 'POST /auth/refresh': () => jsonResponse(authResponse('T0')) });
    renderWithProviders(ui(), { route: '/signup' });
    expect(await screen.findByText('calendar page')).toBeInTheDocument();
  });
});
