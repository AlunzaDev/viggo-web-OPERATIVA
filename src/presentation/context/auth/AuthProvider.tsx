import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { authRepository, loginUseCase, markSessionToken } from "../../di/auth";
import {
  authUserFromObject,
  type AuthUserEntity,
} from "../../../domain/entities/auth-user.entity";
import { hasWebOperativeAccess } from "../../../domain/entities/user-app-access.entity";
import { AuthContext } from "./AuthContext";
import type { LoginPayload } from "./authTypes";
import { browserStorage, storageKeys } from "../../di/storage";

const SESSION_EXPIRED_EVENT = "sikk:session-expired";
const isValidWebOperativeUser = (user: AuthUserEntity): boolean => {
  return (
    user.id.length > 0 && user.active && hasWebOperativeAccess(user.allowedApps)
  );
};

const readStoredUser = (): AuthUserEntity | null => {
  const storedUser = browserStorage.local.get(storageKeys.authUser);

  if (!storedUser) {
    return null;
  }

  try {
    const parsed = JSON.parse(storedUser) as unknown;

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      return null;
    }

    const user = authUserFromObject(parsed as Record<string, unknown>);

    return isValidWebOperativeUser(user) ? user : null;
  } catch {
    return null;
  }
};

const storeSession = (token: string, nextUser: AuthUserEntity): void => {
  browserStorage.local.set(storageKeys.authToken, token);

  browserStorage.local.set(storageKeys.authUser, JSON.stringify(nextUser));
};

const clearStoredSession = (): void => {
  browserStorage.local.remove(storageKeys.authToken);

  browserStorage.local.remove(storageKeys.authUser);
};

const readLocalBarrierBlasterHighScore = (): number => {
  const value = Number(
    browserStorage.local.get(storageKeys.sessionExpiredHighScore),
  );
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
};

const readInitialSession = (): { token: string | null; user: AuthUserEntity | null } => {
  const storedToken = browserStorage.local.get(storageKeys.authToken);
  const storedUser = readStoredUser();

  if (storedToken && storedUser) {
    markSessionToken(storedToken);
    return { token: storedToken, user: storedUser };
  }

  clearStoredSession();
  markSessionToken(null);
  return { token: null, user: null };
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [initialSession] = useState(readInitialSession);

  const [token, setToken] = useState<string | null>(initialSession.token);

  const [user, setUser] = useState<AuthUserEntity | null>(initialSession.user);

  const loading = false;

  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    const handleSessionExpired = () => {
      clearStoredSession();
      markSessionToken(null);
      setToken(null);
      setUser(null);
      setSessionExpired(true);
    };

    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);

    return () => {
      window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
    };
  }, []);

  const login = useCallback(async ({ email, password }: LoginPayload) => {
    setSessionExpired(false);

    const session = await loginUseCase.execute({
      email,
      password,
    });

    if (!isValidWebOperativeUser(session.user)) {
      clearStoredSession();
      markSessionToken(null);

      throw new Error("El usuario no tiene acceso al Web Operativo");
    }

    markSessionToken(session.token);
    let nextUser = session.user;

    try {
      const candidate = Math.max(
        session.user.barrierBlasterHighScore,
        readLocalBarrierBlasterHighScore(),
      );
      const highScore =
        await authRepository.updateBarrierBlasterHighScore(candidate);
      browserStorage.local.set(
        storageKeys.sessionExpiredHighScore,
        String(highScore),
      );
      nextUser = { ...session.user, barrierBlasterHighScore: highScore };
    } catch {
      // El inicio de sesion no debe fallar si la sincronizacion del juego falla.
    }

    storeSession(session.token, nextUser);
    setToken(session.token);
    setUser(nextUser);

    return nextUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authRepository.logout();
    } finally {
      clearStoredSession();
      markSessionToken(null);
      setToken(null);
      setUser(null);
      setSessionExpired(false);
    }
  }, []);

  const value = useMemo(
    () => ({
      token,
      user,
      loading,
      isAuthenticated: Boolean(token && user),
      sessionExpired,
      login,
      logout,
    }),
    [token, user, loading, sessionExpired, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
