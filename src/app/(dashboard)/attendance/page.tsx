"use client";

import { FormEvent, useMemo, useState } from "react";
import { apiClient } from "@/lib/api-client";
import { useDbMode } from "@/context/DbModeContext";
import { useGymData } from "@/hooks/useGymData";
import type { AttendanceLogDTO, MemberDTO } from "@/types/gym";

export default function AttendancePage() {
  const { dbMode } = useDbMode();
  const [dateFilter, setDateFilter] = useState("");
  const attendancePath = dateFilter
    ? `/attendance?date=${encodeURIComponent(dateFilter)}`
    : "/attendance";

  const logsRes = useGymData<AttendanceLogDTO[]>(attendancePath);
  const membersRes = useGymData<MemberDTO[]>("/members");

  const rows = useMemo(() => logsRes.data ?? [], [logsRes.data]);
  const members = useMemo(() => membersRes.data ?? [], [membersRes.data]);

  const [memberId, setMemberId] = useState("");
  const activeMemberId = members.some((m) => m.id === memberId)
    ? memberId
    : (members[0]?.id ?? "");

  const [entryMethod, setEntryMethod] = useState<"RFID" | "BIOMETRIC" | "MANUAL">("RFID");
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2400);
  }

  const inside = useMemo(
    () => rows.filter((r) => r.checkOutTime === null),
    [rows]
  );

  async function handleCheckIn(e: FormEvent) {
    e.preventDefault();
    if (!activeMemberId) return;
    setActionError(null);
    setSubmitting(true);

    const res = await apiClient<AttendanceLogDTO>(dbMode, "/attendance", {
      method: "POST",
      body: JSON.stringify({ memberId: activeMemberId, entryMethod }),
    });
    setSubmitting(false);

    if (!res.success) {
      setActionError(res.error?.message || "Check-in failed.");
      return;
    }

    await logsRes.refresh();
    showToast(`Checked in ${res.data?.memberName ?? "member"}`);
  }

  async function handleCheckOut(log: AttendanceLogDTO) {
    setActionError(null);
    const res = await apiClient<AttendanceLogDTO>(
      dbMode,
      `/attendance/${log.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ action: "CHECK_OUT" }),
      }
    );
    if (!res.success) {
      setActionError(res.error?.message || "Check-out failed.");
      return;
    }
    await logsRes.refresh();
    showToast(`Checked out ${log.memberName ?? "member"}`);
  }

  async function handleDelete(log: AttendanceLogDTO) {
    setActionError(null);
    const res = await apiClient(dbMode, `/attendance/${log.id}`, {
      method: "DELETE",
    });
    if (!res.success) {
      setActionError(res.error?.message || "Failed to delete attendance log.");
      return;
    }
    await logsRes.refresh();
    showToast("Attendance log deleted");
  }

  function formatTime(iso: string | null) {
    if (!iso) return "—";
    return new Date(iso).toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            Gym floor · {dbMode === "sql" ? "PostgreSQL" : "MongoDB"}
          </div>
          <h1>Attendance</h1>
          <p className="subheading">
            Total participation check-in logs, active visitors inside, and
            one-click check-out.
          </p>
        </div>
        <span className="badge">{inside.length} currently inside</span>
      </div>

      {(logsRes.error || actionError) && (
        <div className="alert-error" role="alert">
          <span>{actionError || logsRes.error}</span>
          <button
            className="button light"
            onClick={() => {
              setActionError(null);
              void logsRes.refresh();
            }}
          >
            Dismiss
          </button>
        </div>
      )}

      <form
        className="card"
        onSubmit={handleCheckIn}
        style={{ marginBottom: 18 }}
      >
        <div className="card-head">
          <div>
            <h2>Quick check-in</h2>
            <span>Select a member and log their entry.</span>
          </div>
          <button
            className="button"
            type="submit"
            disabled={submitting || !activeMemberId}
          >
            {submitting ? "Logging…" : "Check in　→"}
          </button>
        </div>
        <div className="modal-grid">
          <div className="form-control">
            <label htmlFor="att-member">Member</label>
            <select
              id="att-member"
              value={activeMemberId}
              onChange={(e) => setMemberId(e.target.value)}
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName} ({m.membershipStatus})
                </option>
              ))}
            </select>
          </div>
          <div className="form-control">
            <label htmlFor="att-method">Entry method</label>
            <select
              id="att-method"
              value={entryMethod}
              onChange={(e) =>
                setEntryMethod(
                  e.target.value as "RFID" | "BIOMETRIC" | "MANUAL"
                )
              }
            >
              <option value="RFID">RFID</option>
              <option value="BIOMETRIC">BIOMETRIC</option>
              <option value="MANUAL">MANUAL</option>
            </select>
          </div>
        </div>
      </form>

      <section className="card table-card" style={{ marginBottom: 18 }}>
        <div className="table-toolbar">
          <h2>Currently inside ({inside.length})</h2>
          <span className="muted">One click to stamp check-out time</span>
        </div>
        <table>
          <thead>
            <tr>
              <th>Member</th>
              <th>Entry method</th>
              <th>Check-in time</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {inside.length === 0 ? (
              <tr>
                <td colSpan={4} className="muted">
                  No members currently checked in.
                </td>
              </tr>
            ) : (
              inside.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.memberName || `Member #${r.memberId}`}</strong>
                  </td>
                  <td>
                    <span className="badge">{r.entryMethod}</span>
                  </td>
                  <td>{formatTime(r.checkInTime)}</td>
                  <td>
                    <button
                      className="button light"
                      onClick={() => void handleCheckOut(r)}
                    >
                      Check out
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <section className="card table-card">
        <div className="table-toolbar">
          <h2>Visit history ({rows.length})</h2>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
              type="date"
              className="search"
              aria-label="Filter check-in date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            />
            {dateFilter && (
              <button
                className="button light"
                onClick={() => setDateFilter("")}
              >
                Clear
              </button>
            )}
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th>Member</th>
              <th>Entry method</th>
              <th>Check-in</th>
              <th>Check-out</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {logsRes.loading && rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted">
                  Loading attendance logs…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted">
                  No attendance logs found.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.memberName || `Member #${r.memberId}`}</td>
                  <td>{r.entryMethod}</td>
                  <td>{formatTime(r.checkInTime)}</td>
                  <td>{formatTime(r.checkOutTime)}</td>
                  <td>
                    <button
                      className="button light"
                      onClick={() => void handleDelete(r)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      {toast && <div className="toast-banner">{toast}</div>}
    </main>
  );
}
