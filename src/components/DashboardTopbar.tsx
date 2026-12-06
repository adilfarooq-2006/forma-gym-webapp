"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useDbMode } from "@/context/DbModeContext";
import { useAuth } from "@/context/AuthContext";
import type { DbEngine } from "@/types/gym";

export default function DashboardTopbar() {
  const { dbMode, setDbMode, engineHealth } = useDbMode();
  const { user, logout } = useAuth();
  const [notice, setNotice] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const router = useRouter();

  useEffect(() => {
    let timer: number | undefined;
    const handleChange = (event: Event) => {
      const nextEngine =
        (event as CustomEvent<DbEngine>).detail ||
        (localStorage.getItem("gym_db_engine") as DbEngine) ||
        "sql";
      setNotice(
        `Switched active database to ${
          nextEngine === "sql" ? "PostgreSQL (SQL)" : "MongoDB (NoSQL)"
        }`
      );
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setNotice(""), 2400);
    };

    window.addEventListener("gym-db-mode-change", handleChange);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("gym-db-mode-change", handleChange);
    };
  }, []);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      router.replace("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <>
      <header className="topbar">
        <div className="crumb">
          <span className="mobile-menu">☰　</span>Workspace　/　
          <b>Gym management</b>
        </div>
        <div className="top-actions">
          <span
            className={`badge ${dbMode === "sql" ? "sql" : "mongo"}`}
            data-testid="active-engine-badge"
          >
            {dbMode === "sql"
              ? "Engine: PostgreSQL (SQL)"
              : "Engine: MongoDB (NoSQL)"}
            {engineHealth.loading
              ? " · checking…"
              : engineHealth.connected
                ? ` · ${engineHealth.latencyMs}ms`
                : " · offline"}
          </span>
          <select
            aria-label="Database engine"
            className="engine-select"
            value={dbMode}
            onChange={(e) => setDbMode(e.target.value as DbEngine)}
          >
            <option value="sql">PostgreSQL · SQL</option>
            <option value="mongo">MongoDB · NoSQL</option>
          </select>
          <div className="avatar">
            {(user?.fullName || user?.username || "AD")
              .slice(0, 2)
              .toUpperCase()}
          </div>
          <div className="user-meta">
            <strong>{user?.fullName || "Staff User"}</strong>
            <span>{user?.role || "STAFF"}</span>
          </div>
          <button
            className="button light"
            onClick={handleLogout}
            disabled={loggingOut}
          >
            {loggingOut ? "Signing out…" : "Logout"}
          </button>
        </div>
      </header>
      {notice && (
        <div
          role="status"
          style={{
            position: "fixed",
            top: 85,
            right: 24,
            zIndex: 20,
            background: "#123d2d",
            color: "white",
            padding: "12px 16px",
            borderRadius: 10,
            fontSize: 12,
            boxShadow: "0 10px 25px rgba(0,0,0,.18)",
          }}
        >
          {notice}
        </div>
      )}
    </>
  );
}
