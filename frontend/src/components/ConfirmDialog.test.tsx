import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog, type ConfirmDialogProps } from './ConfirmDialog';

function setup(props: Partial<ConfirmDialogProps> = {}) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  const view = render(
    <ConfirmDialog
      open
      title="일정을 삭제할까요?"
      confirmLabel="삭제"
      onConfirm={onConfirm}
      onCancel={onCancel}
      {...props}
    />,
  );
  return { onConfirm, onCancel, ...view };
}

describe('WF-12 ConfirmDialog', () => {
  it('WF-12 open=false면 렌더하지 않는다', () => {
    const { container } = setup({ open: false });
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('WF-12 role=dialog, aria-modal, 제목으로 이름이 붙는다', () => {
    const { container } = setup({ description: '되돌릴 수 없습니다.' });
    const dialog = screen.getByRole('dialog', { name: '일정을 삭제할까요?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('되돌릴 수 없습니다.')).toBeInTheDocument();
    expect(container.ownerDocument.querySelector('dialog')).toBeNull();
  });

  it('WF-12 열리면 취소 버튼에 포커스가 간다', () => {
    setup();
    expect(screen.getByRole('button', { name: '취소' })).toHaveFocus();
  });

  it('WF-12 확인 버튼은 onConfirm만 호출한다', async () => {
    const user = userEvent.setup();
    const { onConfirm, onCancel } = setup();
    await user.click(screen.getByRole('button', { name: '삭제' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('WF-12 취소 버튼은 onCancel만 호출한다', async () => {
    const user = userEvent.setup();
    const { onConfirm, onCancel } = setup();
    await user.click(screen.getByRole('button', { name: '취소' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('WF-12 cancelLabel로 취소 문구를 바꿀 수 있다', () => {
    setup({ cancelLabel: '돌아가기' });
    expect(screen.getByRole('button', { name: '돌아가기' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '취소' })).not.toBeInTheDocument();
  });

  it('WF-12 Esc 키는 onCancel을 호출한다', async () => {
    const user = userEvent.setup();
    const { onCancel, onConfirm } = setup();
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('WF-12 배경 클릭은 onCancel을 호출하고 대화상자 안쪽 클릭은 호출하지 않는다', async () => {
    const user = userEvent.setup();
    const { onCancel } = setup();
    const dialog = screen.getByRole('dialog');
    await user.click(dialog);
    expect(onCancel).not.toHaveBeenCalled();
    // 가정: 배경(overlay)은 dialog 요소의 부모다.
    await user.click(dialog.parentElement as HTMLElement);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('WF-12 danger여도 확인 동작은 같다', async () => {
    const user = userEvent.setup();
    const { onConfirm } = setup({ danger: true });
    await user.click(screen.getByRole('button', { name: '삭제' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('WF-12 열림 상태가 바뀌면 대화상자가 사라진다', () => {
    const { rerender, onConfirm, onCancel } = setup();
    rerender(
      <ConfirmDialog
        open={false}
        title="t"
        confirmLabel="삭제"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('WF-12 Tab·Shift+Tab으로 이동해도 포커스가 대화상자 밖으로 나가지 않는다', async () => {
    const user = userEvent.setup();
    setup();
    const dialog = screen.getByRole('dialog');
    for (let i = 0; i < 4; i++) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
    for (let i = 0; i < 4; i++) {
      await user.tab({ shift: true });
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it('FE-15 children을 렌더하고 input에도 포커스가 갈 수 있다', async () => {
    const user = userEvent.setup();
    setup({ children: <input aria-label="확인 입력" /> });
    const input = screen.getByLabelText('확인 입력');
    expect(screen.getByRole('dialog')).toContainElement(input);
    await user.click(input);
    expect(input).toHaveFocus();
    await user.type(input, 'abc');
    expect(input).toHaveValue('abc');
  });

  it('FE-15 confirmDisabled면 확인 버튼이 비활성이고 클릭해도 onConfirm이 호출되지 않는다', async () => {
    const user = userEvent.setup();
    const { onConfirm } = setup({ confirmDisabled: true });
    const button = screen.getByRole('button', { name: '삭제' });
    expect(button).toBeDisabled();
    await user.click(button);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('FE-15 confirmDisabled가 풀리면 확인할 수 있다', async () => {
    const user = userEvent.setup();
    const { onConfirm, rerender, onCancel } = setup({ confirmDisabled: true });
    rerender(
      <ConfirmDialog
        open
        title="t"
        confirmLabel="삭제"
        confirmDisabled={false}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    await user.click(screen.getByRole('button', { name: '삭제' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('FE-15 확인 버튼이 비활성이어도 Tab 순환이 대화상자 안에 머문다(input 포함)', async () => {
    const user = userEvent.setup();
    setup({ confirmDisabled: true, children: <input aria-label="확인 입력" /> });
    const dialog = screen.getByRole('dialog');
    for (let i = 0; i < 5; i++) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
    for (let i = 0; i < 5; i++) {
      await user.tab({ shift: true });
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });
});
