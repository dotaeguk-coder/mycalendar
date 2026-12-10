import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import { MESSAGES } from '../../lib/labels';
import { deferred } from '../../test/helpers';
import { ShareRequestForm } from './ShareRequestForm';

function setup(onSubmit = vi.fn().mockResolvedValue(undefined)) {
  const onCancel = vi.fn();
  const user = userEvent.setup();
  render(<ShareRequestForm onSubmit={onSubmit} onCancel={onCancel} />);
  return { user, onSubmit, onCancel };
}

const loginInput = () => screen.getByLabelText('상대 아이디');
const messageInput = () => screen.getByLabelText('요청 메시지') as HTMLTextAreaElement;
const send = () => screen.getByRole('button', { name: '요청 보내기' });

describe('ShareRequestForm 입력', () => {
  it('WF-10 메시지 카운터는 0/200으로 시작한다', () => {
    setup();
    expect(screen.getByText('0/200')).toBeInTheDocument();
    expect(loginInput()).not.toHaveAttribute('aria-invalid');
    expect(messageInput()).not.toHaveAttribute('aria-invalid');
  });

  it('BR-15b 이모지는 코드 포인트 1자로 센다', async () => {
    const { user } = setup();
    await user.click(messageInput());
    await user.paste('😀');
    expect(screen.getByText('1/200')).toBeInTheDocument();
  });

  it('SC-15 E3 200자에서 타이핑하면 더 입력되지 않는다', async () => {
    const { user } = setup();
    await user.click(messageInput());
    await user.paste('a'.repeat(200));
    await user.type(messageInput(), 'b');
    expect(messageInput().value).toBe('a'.repeat(200));
    expect(screen.getByText('200/200')).toHaveAttribute('data-limit');
  });

  it('SC-15 E3 201자를 붙여넣으면 값은 유지하고 메시지 오류를 인라인으로 보인다', async () => {
    const { user } = setup();
    await user.click(messageInput());
    await user.paste('a'.repeat(201));
    expect(messageInput().value).toHaveLength(201);
    expect(screen.getByText(MESSAGES.SHARE_MESSAGE_TOO_LONG)).toBeInTheDocument();
    expect(messageInput()).toHaveAttribute('aria-invalid', 'true');
    expect(messageInput()).toHaveAccessibleDescription(/200자 이내로 줄여 주세요\./);
  });

  it('SC-15 E3 200자 이하로 지우면 오류가 사라진다', async () => {
    const { user } = setup();
    await user.click(messageInput());
    await user.paste('a'.repeat(201));
    await user.type(messageInput(), '{Backspace}');
    expect(messageInput().value).toHaveLength(200);
    expect(screen.queryByText(MESSAGES.SHARE_MESSAGE_TOO_LONG)).not.toBeInTheDocument();
    expect(messageInput()).not.toHaveAttribute('aria-invalid');
  });
});

describe('ShareRequestForm 제출', () => {
  it('SC-15 E3 정확히 200자는 제출된다', async () => {
    const { user, onSubmit } = setup();
    await user.type(loginInput(), 'userb');
    await user.click(messageInput());
    await user.paste('a'.repeat(200));
    await user.click(send());
    expect(onSubmit).toHaveBeenCalledWith({ loginId: 'userb', message: 'a'.repeat(200) });
  });

  it('SC-15 E3 201자를 붙여넣고 제출하면 오류이고 onSubmit이 없다', async () => {
    const { user, onSubmit } = setup();
    await user.type(loginInput(), 'userb');
    await user.click(messageInput());
    await user.paste('a'.repeat(201));
    await user.click(send());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(MESSAGES.SHARE_MESSAGE_TOO_LONG)).toBeInTheDocument();
    expect(messageInput()).toHaveFocus();
  });

  it('WF-10 빈 아이디는 오류를 보이고 onSubmit 없이 아이디로 포커스한다', async () => {
    const { user, onSubmit } = setup();
    await user.type(messageInput(), '안녕');
    await user.click(send());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(MESSAGES.SHARE_LOGIN_ID_REQUIRED)).toBeInTheDocument();
    expect(loginInput()).toHaveAttribute('aria-invalid', 'true');
    expect(loginInput()).toHaveAccessibleDescription(/아이디를 입력해 주세요\./);
    expect(loginInput()).toHaveFocus();
  });

  it('SC-15 E3 공백만 있는 메시지는 오류이고 메시지로 포커스한다', async () => {
    const { user, onSubmit } = setup();
    await user.type(loginInput(), 'userb');
    await user.type(messageInput(), '   ');
    await user.click(send());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(MESSAGES.SHARE_MESSAGE_REQUIRED)).toBeInTheDocument();
    expect(messageInput()).toHaveAttribute('aria-invalid', 'true');
    expect(messageInput()).toHaveFocus();
  });

  it('WF-10 아이디는 trim하고 메시지는 원문 그대로 보낸다', async () => {
    const { user, onSubmit } = setup();
    await user.type(loginInput(), '  userb  ');
    await user.type(messageInput(), ' 안녕 ');
    await user.click(send());
    expect(onSubmit).toHaveBeenCalledWith({ loginId: 'userb', message: ' 안녕 ' });
  });

  it('WF-10 제출 중에는 보내는 중…으로 바뀌고 비활성이다', async () => {
    const d = deferred<void>();
    const { user } = setup(vi.fn().mockReturnValue(d.promise));
    await user.type(loginInput(), 'userb');
    await user.type(messageInput(), '안녕');
    await user.click(send());
    const busy = await screen.findByRole('button', { name: '보내는 중…' });
    expect(busy).toBeDisabled();
    d.resolve();
    await waitFor(() => expect(screen.getByRole('button', { name: '요청 보내기' })).toBeEnabled());
  });

  it('WF-10 취소는 onCancel을 부른다', async () => {
    const { user, onCancel } = setup();
    await user.click(screen.getByRole('button', { name: '취소' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('ShareRequestForm 서버 오류', () => {
  async function submitWith(error: unknown) {
    const ctx = setup(vi.fn().mockRejectedValue(error));
    await ctx.user.type(loginInput(), 'userb');
    await ctx.user.type(messageInput(), '안녕');
    await ctx.user.click(send());
    return ctx;
  }

  it.each([
    ['SC-15 E1 BR-16', 400, 'SHARE_REQUEST_SELF', '자기 자신에게는 요청할 수 없습니다.'],
    ['SC-15 E2 BR-44', 404, 'USER_NOT_FOUND', '존재하지 않는 아이디입니다.'],
    ['SC-15 E4 BR-17', 409, 'SHARE_REQUEST_DUPLICATE', '이미 요청한 상대입니다.'],
  ])('%s %i %s는 아이디 인라인 오류이고 입력값을 유지한다', async (_sc, status, code, text) => {
    await submitWith(new ApiError(status, code, text));
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(loginInput()).toHaveAttribute('aria-invalid', 'true');
    expect(loginInput()).toHaveAccessibleDescription(new RegExp(text));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(loginInput()).toHaveValue('userb');
    expect(messageInput()).toHaveValue('안녕');
  });

  it('WF-10 400 VALIDATION_ERROR가 메시지 문구와 일치하면 메시지 인라인 오류다', async () => {
    await submitWith(new ApiError(400, 'VALIDATION_ERROR', MESSAGES.SHARE_MESSAGE_REQUIRED));
    expect(await screen.findByText(MESSAGES.SHARE_MESSAGE_REQUIRED)).toBeInTheDocument();
    expect(messageInput()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('WF-13 네트워크 오류는 배너 alert이고 입력값을 유지한다', async () => {
    await submitWith(new ApiError(0, 'NETWORK_ERROR', MESSAGES.NETWORK_ERROR));
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGES.NETWORK_ERROR);
    expect(loginInput()).not.toHaveAttribute('aria-invalid');
    expect(loginInput()).toHaveValue('userb');
    expect(messageInput()).toHaveValue('안녕');
  });

  it('WF-13 그 밖의 400과 ApiError가 아닌 오류도 배너로 알린다', async () => {
    await submitWith(new ApiError(400, 'VALIDATION_ERROR', '다른 검증 오류'));
    expect(await screen.findByRole('alert')).toHaveTextContent('다른 검증 오류');
  });

  it('WF-13 ApiError가 아닌 오류는 UNKNOWN_ERROR 문구 배너다', async () => {
    await submitWith(new Error('boom'));
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGES.UNKNOWN_ERROR);
  });
});
