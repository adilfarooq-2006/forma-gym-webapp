"use client";

import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";
import { useDbMode } from "@/context/DbModeContext";

export function useGymData<T>(path: string | null) {
  const { dbMode, ready: dbReady } = useDbMode();
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [executionMs, setExecutionMs] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    if (!path || !dbReady) return;
    setLoading(true);
    setError(null);
    const res = await apiClient<T>(dbMode, path);
    if (res.success && res.data !== undefined) {
      setData(res.data);
      setExecutionMs(res.meta?.executionMs ?? null);
    } else {
      setError(res.error?.message || "Failed to load data.");
    }
    setLoading(false);
  }, [dbMode, dbReady, path]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!path || !dbReady) return;
      setLoading(true);
      setError(null);
      const res = await apiClient<T>(dbMode, path);
      if (cancelled) return;
      if (res.success && res.data !== undefined) {
        setData(res.data);
        setExecutionMs(res.meta?.executionMs ?? null);
      } else {
        setError(res.error?.message || "Failed to load data.");
      }
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [dbMode, dbReady, path]);

  return { data, setData, loading, error, executionMs, refresh };
}
