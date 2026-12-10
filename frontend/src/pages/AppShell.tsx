import { Outlet, useNavigate } from 'react-router';
import { Layout } from '../components/Layout.tsx';
import { useAuth } from '../features/auth/index.ts';
import { useReceivedRequestCount } from '../features/sharing/index.ts';
import type { SharingOutletContext } from '../features/sharing/index.ts';

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { count, setCount } = useReceivedRequestCount();
  const onLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };
  const context: SharingOutletContext = { reportReceivedCount: setCount };
  return (
    <Layout userName={user?.displayName ?? ''} receivedRequestCount={count} onLogout={onLogout}>
      <Outlet context={context} />
    </Layout>
  );
}
