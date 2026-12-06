"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { authApi } from "@/lib/api-client";
import type {
  AuthSessionDTO,
  AuthUserDTO,
  LoginRequestDTO,
} from "@/types/gym";

interface AuthResult {
  ok: boolean;
  error?: string;
}

interface AuthValue {
  user: AuthUserDTO | null;
  ready: boolean;
  login: (payload: LoginRequestDTO) => Promise<AuthResult>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserDTO | null>(null);
  const [ready, setReady] = useState(false);

  const refreshSession = useCallback(async () => {
    const res = await authApi<AuthUserDTO>("/me", "sql", {
      skipAuthRedirect: true,
    });
    if (res.success && res.data) {
      setUser(res.data);
    } else {
      setUser(null);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      const res = await authApi<AuthUserDTO>("/me", "sql", {
        skipAuthRedirect: true,
      });
      if (!active) return;
      if (res.success && res.data) {
        setUser(res.data);
      } else {
        setUser(null);
      }
      setReady(true);
    }
    void bootstrap();

    const handleUnauthorized = () => {
      setUser(null);
    };
    window.addEventListener("gym-auth-unauthorized", handleUnauthorized);

    return () => {
      active = false;
      window.removeEventListener("gym-auth-unauthorized", handleUnauthorized);
    };
  }, []);

  const login = useCallback(
    async (payload: LoginRequestDTO): Promise<AuthResult> => {
      const res = await authApi<AuthSessionDTO>(
        "/login",
        payload.engine ?? "sql",
        {
          method: "POST",
          body: JSON.stringify(payload),
          skipAuthRedirect: true,
        }
      );

      if (res.success && res.data?.user) {
        setUser(res.data.user);
        setReady(true);
        return { ok: true };
      }

      return {
        ok: false,
        error: res.error?.message || "Invalid username or password.",
      };
    },
    []
  );

  const logout = useCallback(async () => {
    await authApi<{ loggedOut: boolean }>("/logout", "sql", {
      method: "POST",
      skipAuthRedirect: true,
    });
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, ready, login, logout, refreshSession }),
    [user, ready, login, logout, refreshSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
