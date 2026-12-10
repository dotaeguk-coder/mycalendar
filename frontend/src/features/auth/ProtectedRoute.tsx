import { Navigate, Outlet, useLocation } from 'react-router';
import { Skeleton } from '../../components/Skeleton.tsx';
import { useAuth } from './AuthProvider.tsx';

export function ProtectedRoute() {
  const { status, endedByLogout } = useAuth();
  const { pathname, search } = useLocation();
  if (status === 'loading') return <Skeleton />;
  if (status === 'anonymous') {
    return (
      <Navigate to="/login" replace state={{ from: pathname + search, notice: !endedByLogout }} />
    );
  }
  return <Outlet />;
}
