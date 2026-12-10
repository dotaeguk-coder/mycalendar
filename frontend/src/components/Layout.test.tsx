import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { Layout } from './Layout';

function renderLayout(props: { route?: string; count?: number; onLogout?: () => void } = {}) {
  const onLogout = props.onLogout ?? vi.fn();
  render(
    <MemoryRouter initialEntries={[props.route ?? '/calendar']}>
      <Layout userName="홍길동" receivedRequestCount={props.count ?? 0} onLogout={onLogout}>
        <p>본문</p>
      </Layout>
    </MemoryRouter>,
  );
  return { onLogout };
}

async function openUserMenu(user: ReturnType<typeof userEvent.setup>) {
  if (!screen.queryByRole('button', { name: '로그아웃' })) {
    await user.click(screen.getByRole('button', { name: /홍길동/ }));
  }
}

describe('WF-00 Layout', () => {
  it('WF-00 메뉴 4개와 본문, 로고를 렌더한다', () => {
    renderLayout();
    expect(screen.getByText('본문')).toBeInTheDocument();
    expect(screen.getByText('MyCalendar')).toBeInTheDocument();
    expect(screen.getAllByRole('navigation')).toHaveLength(1);
    expect(screen.getByRole('link', { name: /^캘린더/ })).toHaveAttribute('href', '/calendar');
    expect(screen.getByRole('link', { name: /^목록/ })).toHaveAttribute('href', '/list');
    expect(screen.getByRole('link', { name: /^공유/ })).toHaveAttribute('href', '/sharing');
    expect(screen.getByRole('link', { name: /^카테고리/ })).toHaveAttribute('href', '/categories');
  });

  it('WF-00 현재 메뉴에만 aria-current="page"가 붙는다', () => {
    renderLayout({ route: '/list' });
    expect(screen.getByRole('link', { name: /^목록/ })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /^캘린더/ })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: /^공유/ })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: /^카테고리/ })).not.toHaveAttribute('aria-current');
  });

  it('WF-00 받은 요청이 0이면 배지를 숨긴다', () => {
    renderLayout({ count: 0 });
    expect(screen.queryByLabelText(/받은 요청/)).not.toBeInTheDocument();
  });

  it('WF-00 받은 요청이 2면 "받은 요청 2건" 배지를 보여 준다', () => {
    renderLayout({ count: 2 });
    expect(screen.getByLabelText('받은 요청 2건')).toBeInTheDocument();
  });

  it('WF-00 사용자 메뉴의 계정 링크는 /account다', async () => {
    const user = userEvent.setup();
    renderLayout();
    await openUserMenu(user);
    expect(screen.getByRole('link', { name: /계정/ })).toHaveAttribute('href', '/account');
  });

  it('WF-00 로그아웃 버튼을 누르면 onLogout을 호출한다', async () => {
    const user = userEvent.setup();
    const { onLogout } = renderLayout();
    await openUserMenu(user);
    await user.click(screen.getByRole('button', { name: '로그아웃' }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it('WF-00 긴 사용자 이름도 그대로 렌더한다', () => {
    const name = '아주아주아주아주아주아주아주아주아주아주긴이름';
    render(
      <MemoryRouter>
        <Layout userName={name} receivedRequestCount={0} onLogout={() => {}}>
          <p>x</p>
        </Layout>
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: new RegExp(name) })).toBeInTheDocument();
  });
});
