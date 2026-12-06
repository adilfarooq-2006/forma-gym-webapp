"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useAuth } from "@/context/AuthContext";
import { useDbMode } from "@/context/DbModeContext";
import { useGymData } from "@/hooks/useGymData";
import type {
  AttendanceLogDTO,
  DashboardSummaryDTO,
  MemberDTO,
  PaymentDTO,
} from "@/types/gym";

export default function DashboardPage() {
  const { user } = useAuth();
  const { dbMode, engineHealth, refreshHealth } = useDbMode();

  const summaryRes = useGymData<DashboardSummaryDTO>("/dashboard");
  const membersRes = useGymData<MemberDTO[]>("/members");
  const attendanceRes = useGymData<AttendanceLogDTO[]>("/attendance");
  const paymentsRes = useGymData<PaymentDTO[]>("/payments");

  const summary = summaryRes.data;
  const members = useMemo(() => membersRes.data ?? [], [membersRes.data]);
  const attendance = useMemo(
    () => attendanceRes.data ?? [],
    [attendanceRes.data]
  );
  const payments = useMemo(() => paymentsRes.data ?? [], [paymentsRes.data]);

  const occupancyPct = summary && summary.totalLockers > 0
    ? Math.round((summary.occupiedLockers / summary.totalLockers) * 100)
    : 0;
  const availableLockers = summary
    ? Math.max(0, summary.totalLockers - summary.occupiedLockers)
    : 0;

  const stats = [
    [
      "♙",
      "Active members",
      summary ? String(summary.activeMembers) : "—",
      summary ? `${summary.totalMembers} total` : "Loading…",
      `${summary?.totalStaff ?? 0} staff members`,
    ],
    [
      "◷",
      "Check-ins today",
      summary ? String(summary.checkedInToday) : "—",
      `${attendance.filter((a) => !a.checkOutTime).length} inside now`,
      `${attendance.length} total logs`,
    ],
    [
      "▤",
      "Occupied lockers",
      summary ? `${occupancyPct}%` : "—",
      `${availableLockers} available`,
      `${summary?.occupiedLockers ?? 0} / ${summary?.totalLockers ?? 0} assigned`,
    ],
    [
      "＄",
      "Collected revenue",
      summary ? `Rs ${summary.totalRevenue.toLocaleString()}` : "—",
      `${payments.filter((p) => p.status === "PAID").length} paid invoices`,
      `${summary?.activeClasses ?? 0} active classes`,
    ],
  ];

  const recentActivity = useMemo(() => {
    const items: Array<{
      id: string;
      icon: string;
      title: string;
      detail: string;
      time: string;
      ts: number;
    }> = [];

    for (const log of attendance.slice(0, 4)) {
      const ts = new Date(log.checkInTime).getTime();
      items.push({
        id: `att-${log.id}`,
        icon: "◷",
        title: log.checkOutTime ? "Member visit completed" : "Member checked in",
        detail: `${log.memberName || `Member #${log.memberId}`} · ${log.entryMethod}`,
        time: new Date(log.checkInTime).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
        ts,
      });
    }

    for (const pay of payments.slice(0, 4)) {
      const ts = new Date(pay.paymentDate).getTime();
      items.push({
        id: `pay-${pay.id}`,
        icon: "＄",
        title: `Payment (${pay.status})`,
        detail: `Rs ${pay.amount.toLocaleString()} · ${pay.payerDisplayName || pay.payerType}`,
        time: new Date(pay.paymentDate).toLocaleDateString([], {
          month: "short",
          day: "numeric",
        }),
        ts,
      });
    }

    return items.sort((a, b) => b.ts - a.ts).slice(0, 5);
  }, [attendance, payments]);

  const weeklyChartPoints = useMemo(() => {
    const counts = [0, 0, 0, 0, 0, 0, 0];
    for (const log of attendance) {
      const day = new Date(log.checkInTime).getDay(); // 0=Sun..6=Sat
      const monIndex = (day + 6) % 7;
      counts[monIndex] += 1;
    }
    const maxCount = Math.max(1, ...counts);
    const coords = counts.map((count, i) => {
      const x = Math.round((i / 6) * 700);
      const y = Math.round(175 - (count / maxCount) * 140);
      return { x, y, count };
    });
    const linePath = coords
      .map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x},${pt.y}`)
      .join(" ");
    const areaPath = `${linePath} L700,200 L0,200 Z`;
    return { coords, linePath, areaPath };
  }, [attendance]);

  const anyError =
    summaryRes.error || membersRes.error || attendanceRes.error || paymentsRes.error;

  const todayFormatted = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">{todayFormatted}</div>
          <h1>Welcome, {user?.fullName || "Admin"} 👋</h1>
          <p className="subheading">
            Live gym operations backed by{" "}
            {dbMode === "sql" ? "PostgreSQL 16 (SQL)" : "MongoDB 8 (NoSQL)"}.
          </p>
        </div>
        <Link className="button" href="/members">
          ＋　Add new member
        </Link>
      </div>

      {anyError && (
        <div className="alert-error" role="alert">
          <span>{anyError}</span>
          <button
            className="button light"
            onClick={() => {
              void summaryRes.refresh();
              void membersRes.refresh();
              void attendanceRes.refresh();
              void paymentsRes.refresh();
            }}
          >
            Retry
          </button>
        </div>
      )}

      <section className="stats-grid">
        {stats.map(([icon, label, value, trend, detail]) => (
          <article className="stat-card" key={label}>
            <div className="stat-top">
              <span>{label}</span>
              <span className="stat-icon">{icon}</span>
            </div>
            <div className="stat-value">{value}</div>
            <div className="trend">
              ↗ {trend} <span>{detail}</span>
            </div>
          </article>
        ))}
      </section>

      <section className="panel-grid">
        <article className="card">
          <div className="card-head">
            <div>
              <h2>Gym activity</h2>
              <span>Check-ins distribution by weekday ({attendance.length} logs)</span>
            </div>
            <span className={`badge ${dbMode === "sql" ? "sql" : "mongo"}`}>
              {dbMode === "sql" ? "SQL" : "MongoDB"}
            </span>
          </div>
          <div className="chart">
            <svg
              viewBox="0 0 700 200"
              preserveAspectRatio="none"
              role="img"
              aria-label="Check-ins chart"
            >
              <defs>
                <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor="#45a96e" stopOpacity=".24" />
                  <stop offset="1" stopColor="#45a96e" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={weeklyChartPoints.areaPath} fill="url(#area)" />
              <path
                d={weeklyChartPoints.linePath}
                fill="none"
                stroke="#258953"
                strokeWidth="3"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
          <div className="chart-labels">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, idx) => (
              <span key={d}>
                {d} ({weeklyChartPoints.coords[idx]?.count ?? 0})
              </span>
            ))}
          </div>
        </article>

        <article className="card">
          <div className="card-head">
            <div>
              <h2>Recent activity</h2>
              <span>Latest attendance &amp; payments</span>
            </div>
            <Link className="muted" href="/attendance">
              View all
            </Link>
          </div>
          <div className="activity">
            {recentActivity.length === 0 ? (
              <p className="muted">No recent activity recorded yet.</p>
            ) : (
              recentActivity.map((item) => (
                <div className="activity-row" key={item.id}>
                  <div className="activity-dot">{item.icon}</div>
                  <div className="activity-copy">
                    <strong>{item.title}</strong>
                    <span>{item.detail}</span>
                  </div>
                  <span className="activity-time">{item.time}</span>
                </div>
              ))
            )}
          </div>
        </article>
      </section>

      <section className="panel-grid">
        <article className="card">
          <div className="card-head">
            <div>
              <h2>Database health</h2>
              <span>Live connection status from /api/{dbMode}/health</span>
            </div>
            <span
              className={`badge ${engineHealth.connected ? "" : "red"}`}
            >
              {engineHealth.loading
                ? "Checking…"
                : engineHealth.connected
                  ? "● Connected"
                  : "● Disconnected"}
            </span>
          </div>
          <p className="stat-value" style={{ fontSize: 20 }}>
            {dbMode === "sql" ? "PostgreSQL · SQL" : "MongoDB · NoSQL"}
          </p>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span className="muted">
              Live ping latency: {engineHealth.latencyMs} ms · Query time:{" "}
              {summaryRes.executionMs ?? "—"} ms
            </span>
            <button
              className="button light"
              onClick={() => void refreshHealth()}
            >
              Ping DB
            </button>
          </div>
        </article>

        <article className="card">
          <div className="card-head">
            <h2>Quick actions</h2>
            <span>Direct live database routes</span>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link className="button" href="/members">
              ＋ New member
            </Link>
            <Link className="button light" href="/attendance">
              Check in member
            </Link>
            <Link className="button light" href="/payments">
              Record payment
            </Link>
            <Link className="button light" href="/lab-queries">
              Run lab queries
            </Link>
          </div>
          <p className="muted" style={{ marginTop: 12 }}>
            Changes persist directly to{" "}
            {dbMode === "sql" ? "PostgreSQL (gym_db)" : "MongoDB (gym_nosql)"}.
          </p>
        </article>
      </section>

      <section className="card table-card">
        <div className="table-toolbar">
          <h2>Recently added members</h2>
          <Link className="button light" href="/members">
            View all members　→
          </Link>
        </div>
        <table>
          <thead>
            <tr>
              <th>Member</th>
              <th>Plan</th>
              <th>Locker</th>
              <th>Joined</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {membersRes.loading && members.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted">
                  Loading members…
                </td>
              </tr>
            ) : members.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted">
                  No members found in {dbMode.toUpperCase()}.
                </td>
              </tr>
            ) : (
              members.slice(0, 6).map((m) => (
                <tr key={m.id}>
                  <td>
                    <div className="person-cell">
                      <span className="mini-avatar">
                        {m.fullName
                          .split(" ")
                          .map((w) => w[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase()}
                      </span>
                      <span>
                        <strong>{m.fullName}</strong>
                        <br />
                        <span className="muted">{m.email}</span>
                      </span>
                    </div>
                  </td>
                  <td>{m.planName || m.planId}</td>
                  <td>{m.lockerNumber || "—"}</td>
                  <td>{m.joinDate}</td>
                  <td>
                    <span
                      className={`badge ${
                        m.membershipStatus === "ACTIVE"
                          ? ""
                          : m.membershipStatus === "FROZEN"
                            ? "amber"
                            : "red"
                      }`}
                    >
                      {m.membershipStatus}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </main>
  );
}
