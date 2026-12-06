"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useDbMode } from "@/context/DbModeContext";
import type { DbEngine } from "@/types/gym";

export default function LoginPage() {
  const { dbMode, setDbMode } = useDbMode();
  const { user, ready, login } = useAuth();
  const router = useRouter();

  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("Admin@123");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (ready && user) {
      router.replace("/");
    }
  }, [ready, user, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await login({
        username: username.trim(),
        password,
        engine: dbMode,
      });

      if (res.ok) {
        setSubmitting(false);
        router.replace("/");
        router.refresh();
      } else {
        setError(res.error || "Invalid username or password.");
        setSubmitting(false);
      }
    } catch {
      setError("Sign in failed. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <main className="login-wrap">
      <section className="login-art">
        <div className="brand">
          <span
            className="brand-mark"
            style={{ background: "#d9fa74", color: "#123d2d" }}
          >
            ✦
          </span>
          <span>FORMA / GYM</span>
        </div>
        <div>
          <div className="eyebrow" style={{ color: "#d9fa74" }}>
            DUAL-DB GYM MANAGEMENT SYSTEM
          </div>
          <h1>
            Your gym.
            <br />
            In great shape.
          </h1>
          <p>
            One clear view of your members, team, classes, lockers, and payments —
            powered simultaneously by PostgreSQL 16 and MongoDB 8.
          </p>
        </div>
        <span style={{ color: "#afc9ba", fontSize: 12 }}>
          CSC371 DATABASE SYSTEMS · FORMA GYM PLATFORM · 2026
        </span>
      </section>
      <section className="login-box">
        <div className="eyebrow">STAFF JWT SIGN IN</div>
        <h2>Welcome back</h2>
        <p>
          Sign in with your staff account. Your session persists seamlessly across
          PostgreSQL and MongoDB mode switches.
        </p>
        {error && (
          <div className="alert-error" role="alert">
            <span>{error}</span>
          </div>
        )}
        <form onSubmit={handleSubmit}>
          <div className="form-control">
            <label htmlFor="engine">Active database engine</label>
            <select
              id="engine"
              name="engine"
              value={dbMode}
              onChange={(event) => setDbMode(event.target.value as DbEngine)}
            >
              <option value="sql">PostgreSQL · SQL</option>
              <option value="mongo">MongoDB · NoSQL</option>
            </select>
          </div>
          <div className="form-control">
            <label htmlFor="username">Username</label>
            <input
              id="username"
              name="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              required
              autoComplete="username"
            />
          </div>
          <div className="form-control">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              name="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              autoComplete="current-password"
            />
          </div>
          <button
            className="button"
            type="submit"
            disabled={submitting}
            style={{ width: "100%", padding: 13, marginTop: 8 }}
          >
            {submitting ? "Signing in…" : "Sign in to dashboard　→"}
          </button>
        </form>
        <p style={{ marginTop: 20, fontSize: 11, color: "var(--muted)" }}>
          Seeded staff credentials: <code>admin</code> / <code>Admin@123</code>{" "}
          (or <code>reception</code> / <code>Admin@123</code>)
        </p>
      </section>
    </main>
  );
}
