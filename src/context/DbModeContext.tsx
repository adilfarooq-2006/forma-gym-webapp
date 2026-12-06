"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { apiClient } from "@/lib/api-client";
import type { DbEngine, EngineHealthDTO } from "@/types/gym";

export type { DbEngine };

interface EngineHealthState {
  connected: boolean;
  latencyMs: number;
  loading: boolean;
}

interface DbModeValue {
  dbMode: DbEngine;
  ready: boolean;
  setDbMode: (mode: DbEngine) => void;
  toggleDbMode: () => void;
  engineHealth: EngineHealthState;
  refreshHealth: () => Promise<void>;
}

const DbModeContext = createContext<DbModeValue | null>(null);

function subscribeDbMode(callback: () => void): () => void {
  window.addEventListener("gym-db-mode-change", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("gym-db-mode-change", callback);
    window.removeEventListener("storage", callback);
  };
}

function getClientDbMode(): DbEngine {
  try {
    const saved = localStorage.getItem("gym_db_engine");
    return saved === "mongo" ? "mongo" : "sql";
  } catch {
    return "sql";
  }
}

const noopSubscribe = () => () => {};

export function DbModeProvider({ children }: { children: React.ReactNode }) {
  const dbMode = useSyncExternalStore(
    subscribeDbMode,
    getClientDbMode,
    (): DbEngine => "sql"
  );
  const ready = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );

  const [engineHealth, setEngineHealth] = useState<EngineHealthState>({
    connected: false,
    latencyMs: 0,
    loading: true,
  });

  const fetchHealth = useCallback(async (engine: DbEngine) => {
    setEngineHealth((prev) => ({ ...prev, loading: true }));
    const res = await apiClient<EngineHealthDTO>(engine, "/health", {
      skipAuthRedirect: true,
    });
    if (res.success && res.data) {
      setEngineHealth({
        connected: res.data.connected,
        latencyMs: res.data.latencyMs,
        loading: false,
      });
    } else {
      setEngineHealth({
        connected: false,
        latencyMs: 0,
        loading: false,
      });
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;

    async function run() {
      const res = await apiClient<EngineHealthDTO>(dbMode, "/health", {
        skipAuthRedirect: true,
      });
      if (cancelled) return;
      if (res.success && res.data) {
        setEngineHealth({
          connected: res.data.connected,
          latencyMs: res.data.latencyMs,
          loading: false,
        });
      } else {
        setEngineHealth({
          connected: false,
          latencyMs: 0,
          loading: false,
        });
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [dbMode, ready]);

  const setDbMode = useCallback((value: DbEngine) => {
    try {
      localStorage.setItem("gym_db_engine", value);
    } catch {
      // ignore
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent<DbEngine>("gym-db-mode-change", { detail: value })
      );
    }
  }, []);

  const toggleDbMode = useCallback(() => {
    setDbMode(dbMode === "sql" ? "mongo" : "sql");
  }, [dbMode, setDbMode]);

  const refreshHealth = useCallback(async () => {
    await fetchHealth(dbMode);
  }, [dbMode, fetchHealth]);

  const value = useMemo(
    () => ({
      dbMode,
      ready,
      setDbMode,
      toggleDbMode,
      engineHealth,
      refreshHealth,
    }),
    [dbMode, ready, setDbMode, toggleDbMode, engineHealth, refreshHealth]
  );

  return (
    <DbModeContext.Provider value={value}>{children}</DbModeContext.Provider>
  );
}

export function useDbMode() {
  const context = useContext(DbModeContext);
  if (!context) {
    throw new Error("useDbMode must be used within DbModeProvider");
  }
  return context;
}
