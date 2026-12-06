"use client";

import { FormEvent, useMemo, useState } from "react";
import { apiClient } from "@/lib/api-client";
import { useDbMode } from "@/context/DbModeContext";
import { useGymData } from "@/hooks/useGymData";
import type { LockerDTO, MemberDTO, MembershipPlanDTO } from "@/types/gym";

export default function PlansLockersPage() {
  const { dbMode } = useDbMode();
  const plansRes = useGymData<MembershipPlanDTO[]>("/plans");
  const lockersRes = useGymData<LockerDTO[]>("/lockers");
  const membersRes = useGymData<MemberDTO[]>("/members");

  const plans = useMemo(() => plansRes.data ?? [], [plansRes.data]);
  const lockers = useMemo(() => lockersRes.data ?? [], [lockersRes.data]);
  const members = useMemo(() => membersRes.data ?? [], [membersRes.data]);

  const [tab, setTab] = useState<"Plans" | "Lockers">("Plans");

  // Plan modal
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<MembershipPlanDTO | null>(null);
  const [planName, setPlanName] = useState("");
  const [durationMonths, setDurationMonths] = useState("1");
  const [monthlyFee, setMonthlyFee] = useState("5000");
  const [includesClasses, setIncludesClasses] = useState(false);
  const [description, setDescription] = useState("");

  // Locker create modal
  const [lockerCreateOpen, setLockerCreateOpen] = useState(false);
  const [lockerNumber, setLockerNumber] = useState("");
  const [lockerZone, setLockerZone] = useState<"MENS" | "WOMENS" | "VIP">("MENS");
  const [monthlyRent, setMonthlyRent] = useState("800");

  // Locker assign modal
  const [editLocker, setEditLocker] = useState<LockerDTO | null>(null);
  const [assignedMemberId, setAssignedMemberId] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  }

  function openAddPlan() {
    setEditingPlan(null);
    setPlanName("");
    setDurationMonths("1");
    setMonthlyFee("5000");
    setIncludesClasses(false);
    setDescription("");
    setModalError(null);
    setPlanModalOpen(true);
  }

  function openEditPlan(plan: MembershipPlanDTO) {
    setEditingPlan(plan);
    setPlanName(plan.planName);
    setDurationMonths(String(plan.durationMonths));
    setMonthlyFee(String(plan.monthlyFee));
    setIncludesClasses(plan.includesClasses);
    setDescription(plan.description ?? "");
    setModalError(null);
    setPlanModalOpen(true);
  }

  async function savePlan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setModalError(null);
    setSubmitting(true);

    const payload = {
      planName: planName.trim(),
      durationMonths: Number(durationMonths),
      monthlyFee: Number(monthlyFee),
      includesClasses,
      description: description.trim() || undefined,
    };

    const res = editingPlan
      ? await apiClient<MembershipPlanDTO>(dbMode, `/plans/${editingPlan.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        })
      : await apiClient<MembershipPlanDTO>(dbMode, "/plans", {
          method: "POST",
          body: JSON.stringify(payload),
        });
    setSubmitting(false);

    if (!res.success) {
      setModalError(res.error?.message || "Failed to save plan.");
      return;
    }

    setPlanModalOpen(false);
    setEditingPlan(null);
    await plansRes.refresh();
    showToast(editingPlan ? "Plan updated" : "Plan created");
  }

  async function deletePlan(plan: MembershipPlanDTO) {
    setPageError(null);
    const res = await apiClient(dbMode, `/plans/${plan.id}`, {
      method: "DELETE",
    });
    if (!res.success) {
      setPageError(res.error?.message || "Failed to delete plan.");
      return;
    }
    await plansRes.refresh();
    showToast(`Deleted plan ${plan.planName}`);
  }

  async function createLocker(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setModalError(null);
    setSubmitting(true);
    const res = await apiClient<LockerDTO>(dbMode, "/lockers", {
      method: "POST",
      body: JSON.stringify({
        lockerNumber: lockerNumber.trim(),
        zone: lockerZone,
        monthlyRent: Number(monthlyRent),
      }),
    });
    setSubmitting(false);
    if (!res.success) {
      setModalError(res.error?.message || "Failed to create locker.");
      return;
    }
    setLockerCreateOpen(false);
    setLockerNumber("");
    await lockersRes.refresh();
    showToast(`Added locker ${res.data?.lockerNumber ?? ""}`);
  }

  async function saveLockerAssignment() {
    if (!editLocker) return;
    setModalError(null);
    setSubmitting(true);
    const res = await apiClient<LockerDTO>(dbMode, `/lockers/${editLocker.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        assignedMemberId: assignedMemberId ? assignedMemberId : null,
      }),
    });
    setSubmitting(false);

    if (!res.success) {
      setModalError(res.error?.message || "Failed to update locker assignment.");
      return;
    }

    setEditLocker(null);
    await lockersRes.refresh();
    showToast(
      assignedMemberId ? "Locker assigned (1:1)" : "Locker released"
    );
  }

  async function deleteLocker(locker: LockerDTO) {
    setModalError(null);
    setSubmitting(true);
    const res = await apiClient(dbMode, `/lockers/${locker.id}`, {
      method: "DELETE",
    });
    setSubmitting(false);
    if (!res.success) {
      setModalError(res.error?.message || "Failed to delete locker.");
      return;
    }
    setEditLocker(null);
    await lockersRes.refresh();
    showToast(`Deleted locker ${locker.lockerNumber}`);
  }

  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            Membership &amp; facilities ·{" "}
            {dbMode === "sql" ? "PostgreSQL" : "MongoDB"}
          </div>
          <h1>Plans &amp; lockers</h1>
          <p className="subheading">
            BCNF membership tiers (409 delete guard) and 1:1 locker assignments.
          </p>
        </div>
      </div>

      {(plansRes.error || lockersRes.error || pageError) && (
        <div className="alert-error" role="alert">
          <span>{pageError || plansRes.error || lockersRes.error}</span>
          <button
            className="button light"
            onClick={() => setPageError(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 18 }}>
        {(["Plans", "Lockers"] as const).map((t) => (
          <button
            key={t}
            className={`button ${tab === t ? "" : "light"}`}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
        {tab === "Plans" ? (
          <button
            className="button"
            style={{ marginLeft: "auto" }}
            onClick={openAddPlan}
          >
            ＋ Add plan
          </button>
        ) : (
          <button
            className="button"
            style={{ marginLeft: "auto" }}
            onClick={() => {
              setModalError(null);
              setLockerNumber("");
              setLockerCreateOpen(true);
            }}
          >
            ＋ Add locker
          </button>
        )}
      </div>

      {tab === "Plans" ? (
        <section className="card table-card">
          <table>
            <thead>
              <tr>
                <th>Plan</th>
                <th>Duration</th>
                <th>Monthly fee</th>
                <th>Classes included</th>
                <th>Description</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {plans.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.planName}</strong>
                  </td>
                  <td>{p.durationMonths} month(s)</td>
                  <td>Rs {p.monthlyFee.toLocaleString()}</td>
                  <td>{p.includesClasses ? "Yes" : "No"}</td>
                  <td className="muted">{p.description || "—"}</td>
                  <td>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        className="button light"
                        onClick={() => openEditPlan(p)}
                      >
                        Edit
                      </button>
                      <button
                        className="button light"
                        onClick={() => void deletePlan(p)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : (
        <div className="content-grid">
          {lockers.map((l) => (
            <button
              key={l.id}
              className="card feature-card"
              style={{
                textAlign: "left",
                borderColor: l.assignedMemberId ? "#c7e2ce" : "#e7ece8",
                background: l.assignedMemberId ? "#f1f8f2" : "white",
              }}
              onClick={() => {
                setModalError(null);
                setEditLocker(l);
                setAssignedMemberId(l.assignedMemberId ?? "");
              }}
            >
              <div className="stat-top">
                <strong>{l.lockerNumber}</strong>
                <span className={`badge ${l.assignedMemberId ? "amber" : ""}`}>
                  {l.assignedMemberId ? "Occupied" : "Available"}
                </span>
              </div>
              <p>
                {l.zone} · Rs {l.monthlyRent.toLocaleString()}/mo
              </p>
              <span className="muted">
                {l.assignedMemberName || "Click to assign member"}
              </span>
            </button>
          ))}
        </div>
      )}

      {planModalOpen && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPlanModalOpen(false);
          }}
        >
          <form className="card modal-card" onSubmit={savePlan}>
            <div className="card-head">
              <h2>
                {editingPlan
                  ? `Edit ${editingPlan.planName}`
                  : "Add membership plan"}
              </h2>
              <button
                type="button"
                className="button light"
                onClick={() => setPlanModalOpen(false)}
              >
                Close
              </button>
            </div>
            {modalError && (
              <div className="alert-error" role="alert">
                <span>{modalError}</span>
              </div>
            )}
            <div className="modal-grid">
              <div className="form-control">
                <label htmlFor="p-name">Plan name</label>
                <input
                  id="p-name"
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  required
                />
              </div>
              <div className="form-control">
                <label htmlFor="p-dur">Duration (months)</label>
                <input
                  id="p-dur"
                  type="number"
                  min="1"
                  value={durationMonths}
                  onChange={(e) => setDurationMonths(e.target.value)}
                  required
                />
              </div>
              <div className="form-control">
                <label htmlFor="p-fee">Monthly fee (Rs)</label>
                <input
                  id="p-fee"
                  type="number"
                  min="0"
                  value={monthlyFee}
                  onChange={(e) => setMonthlyFee(e.target.value)}
                  required
                />
              </div>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={includesClasses}
                  onChange={(e) => setIncludesClasses(e.target.checked)}
                />
                Includes group classes
              </label>
            </div>
            <div className="form-control">
              <label htmlFor="p-desc">Description</label>
              <textarea
                id="p-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <button className="button" type="submit" disabled={submitting}>
              {submitting ? "Saving…" : "Save plan"}
            </button>
          </form>
        </div>
      )}

      {lockerCreateOpen && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLockerCreateOpen(false);
          }}
        >
          <form className="card modal-card" onSubmit={createLocker}>
            <div className="card-head">
              <h2>Add locker</h2>
              <button
                type="button"
                className="button light"
                onClick={() => setLockerCreateOpen(false)}
              >
                Close
              </button>
            </div>
            {modalError && (
              <div className="alert-error" role="alert">
                <span>{modalError}</span>
              </div>
            )}
            <div className="modal-grid">
              <div className="form-control">
                <label htmlFor="l-num">Locker number</label>
                <input
                  id="l-num"
                  value={lockerNumber}
                  onChange={(e) => setLockerNumber(e.target.value)}
                  placeholder="V-004"
                  required
                />
              </div>
              <div className="form-control">
                <label htmlFor="l-zone">Zone</label>
                <select
                  id="l-zone"
                  value={lockerZone}
                  onChange={(e) =>
                    setLockerZone(e.target.value as "MENS" | "WOMENS" | "VIP")
                  }
                >
                  <option value="MENS">MENS</option>
                  <option value="WOMENS">WOMENS</option>
                  <option value="VIP">VIP</option>
                </select>
              </div>
              <div className="form-control">
                <label htmlFor="l-rent">Monthly rent (Rs)</label>
                <input
                  id="l-rent"
                  type="number"
                  min="0"
                  value={monthlyRent}
                  onChange={(e) => setMonthlyRent(e.target.value)}
                  required
                />
              </div>
            </div>
            <button className="button" type="submit" disabled={submitting}>
              {submitting ? "Adding…" : "Save locker"}
            </button>
          </form>
        </div>
      )}

      {editLocker && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditLocker(null);
          }}
        >
          <section className="card modal-card" style={{ width: "min(460px, 100%)" }}>
            <div className="card-head">
              <h2>Locker {editLocker.lockerNumber}</h2>
              <button
                className="button light"
                onClick={() => setEditLocker(null)}
              >
                Close
              </button>
            </div>
            <p className="subheading">
              1:1 constraint: each member may own at most one locker (enforced by
              DB unique constraint, returning 409 on conflict).
            </p>
            {modalError && (
              <div className="alert-error" role="alert" style={{ marginTop: 12 }}>
                <span>{modalError}</span>
              </div>
            )}
            <div className="form-control" style={{ marginTop: 14 }}>
              <label htmlFor="l-member">Assigned member</label>
              <select
                id="l-member"
                value={assignedMemberId}
                onChange={(e) => setAssignedMemberId(e.target.value)}
              >
                <option value="">Unassigned (Available)</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName}
                    {m.lockerNumber ? ` (has ${m.lockerNumber})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <button
                type="button"
                className="button danger"
                onClick={() => void deleteLocker(editLocker)}
                disabled={submitting}
              >
                Delete locker
              </button>
              <button
                type="button"
                className="button"
                onClick={() => void saveLockerAssignment()}
                disabled={submitting}
              >
                {submitting ? "Saving…" : "Save assignment"}
              </button>
            </div>
          </section>
        </div>
      )}

      {toast && <div className="toast-banner">{toast}</div>}
    </main>
  );
}
