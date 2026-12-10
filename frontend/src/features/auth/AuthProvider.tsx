import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import * as authApi from '../../api/auth.ts';
import { ApiError, configureAuthBridge, refreshSession } from '../../api/client.ts';
import type { AuthResponse, LoginRequest, SignupRequest, User } from '../../api/types.ts';
import { logger } from '../../lib/logger.ts';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

export interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  endedByLogout: boolean;
  login(input: LoginRequest): Promise<void>;
  signup(input: SignupRequest): Promise<void>;
  logout(): Promise<void>;
  withdraw(): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthState {
  status: AuthStatus;
  user: User | null;
  endedByLogout: boolean;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // Access Token은 ref에만 둔다. state·Context·storage에 두지 않는다(L-16, NFR-15).
  const tokenRef = useRef<string | null>(null);
  const [state, setState] = useState<AuthState>({
    status: 'loading',
    user: null,
    endedByLogout: false,
  });

  const setSession = useCallback((session: AuthResponse) => {
    tokenRef.current = session.accessToken;
    setState({ status: 'authenticated', user: session.user, endedByLogout: false });
  }, []);

  const clearSession = useCallback((endedByLogout: boolean) => {
    tokenRef.current = null;
    setState({ status: 'anonymous', user: null, endedByLogout });
  }, []);

  useEffect(() => {
    let active = true;
    configureAuthBridge({
      getAccessToken: () => tokenRef.current,
      onSession: setSession,
      onSessionLost: () => clearSession(false),
    });
    // 앱 시작 시 재발급으로 로그인 복원(AA-02). 진행 중 요청에 합류하므로 StrictMode에서도 1건이다.
    refreshSession().then(
      (session) => {
        if (!active) return;
        setSession(session);
        logger.info('session restored');
      },
      (err: unknown) => {
        if (!active) return;
        clearSession(false);
        if (err instanceof ApiError && err.status === 401) logger.info('session anonymous');
        else logger.warn('session restore failed', { error: String(err) });
      },
    );
    return () => {
      active = false;
      configureAuthBridge(null);
    };
  }, [setSession, clearSession]);

  const login = useCallback(
    async (input: LoginRequest) => {
      setSession(await authApi.login(input));
      logger.info('login ok');
    },
    [setSession],
  );

  const signup = useCallback(
    async (input: SignupRequest) => {
      setSession(await authApi.signup(input));
      logger.info('signup ok');
    },
    [setSession],
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch (err) {
      logger.warn('logout api failed', { error: String(err) });
    }
    clearSession(true);
    logger.info('logout');
  }, [clearSession]);

  const withdraw = useCallback(async () => {
    try {
      await authApi.deleteAccount();
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      logger.warn('account withdraw failed', { status: apiErr?.status, code: apiErr?.code });
      throw err;
    }
    clearSession(true);
    logger.info('account withdrawn', {});
  }, [clearSession]);

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, login, signup, logout, withdraw }),
    [state, login, signup, logout, withdraw],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth는 AuthProvider 안에서만 사용할 수 있습니다.');
  return ctx;
}
