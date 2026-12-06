"use client";

import { FormEvent, useMemo, useState } from "react";
import { apiClient } from "@/lib/api-client";
import { useDbMode } from "@/context/DbModeContext";
import { useGymData } from "@/hooks/useGymData";
import type { LockerDTO, MemberDTO, MembershipPlanDTO } from "@/types/gym";

export default function MembersPage() {
  const { dbMode } = useDbMode();
  const membersRes = useGymData<MemberDTO[]>("/members");
  const plansRes = useGymData<MembershipPlanDTO[]>("/plans");
  const lockersRes = useGymData<LockerDTO[]>("/lockers");

  const rows = useMemo(() => membersRes.data ?? [], [membersRes.data]);
  const plans = useMemo(() => plansRes.data ?? [], [plansRes.data]);
  const lockers = useMemo(() => lockersRes.data ?? [], [lockersRes.data]);

  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<MemberDTO | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<MemberDTO | null>(null);

  // Form fields
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [cnic, setCnic] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("1998-01-01");
  const [phones, setPhones] = useState<string[]>([""]);
  const [planId, setPlanId] = useState("");
  const [membershipStatus, setMembershipStatus] = useState<
    "ACTIVE" | "EXPIRED" | "FROZEN"
  >("ACTIVE");
  const [lockerId, setLockerId] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  }

  function openCreateModal() {
    setEditing(null);
    setFullName("");
    setEmail("");
    setCnic("");
    setDateOfBirth("1998-01-01");
    setPhones([""]);
    setPlanId(plans[0]?.id ?? "");
    setMembershipStatus("ACTIVE");
    setLockerId("");
    setFormError(null);
    setOpen(true);
  }

  function openEditModal(member: MemberDTO) {
    const currentLocker = lockers.find(
      (l) => l.assignedMemberId === member.id
    );
    setEditing(member);
    setFullName(member.fullName);
    setEmail(member.email);
    setCnic(member.cnic);
    setDateOfBirth(member.dateOfBirth);
    setPhones(member.phones.length > 0 ? member.phones : [""]);
    setPlanId(member.planId);
    setMembershipStatus(member.membershipStatus);
    setLockerId(currentLocker?.id ?? "");
    setFormError(null);
    setOpen(true);
  }

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (filter === "ALL" || r.membershipStatus === filter) &&
        (!q ||
          `${r.fullName} ${r.email} ${r.cnic} ${r.phones.join(" ")}`
            .toLowerCase()
            .includes(q))
    );
  }, [rows, filter, search]);

  const availableLockers = useMemo(
    () =>
      lockers.filter(
        (l) =>
          l.assignedMemberId === null ||
          (editing && l.assignedMemberId === editing.id)
      ),
    [lockers, editing]
  );

  const isProfileLocked =
    editing !== null &&
    (editing.membershipStatus === "FROZEN" ||
      editing.membershipStatus === "EXPIRED");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);

    if (isProfileLocked && editing) {
      setSubmitting(true);
      const res = await apiClient<MemberDTO>(dbMode, `/members/${editing.id}`, {
        method: "PATCH",
        body: JSON.stringify({ membershipStatus }),
      });
      setSubmitting(false);

      if (!res.success) {
        setFormError(res.error?.message || "Failed to update member status.");
        return;
      }

      setOpen(false);
      setEditing(null);
      await membersRes.refresh();
      showToast(`Updated ${res.data?.fullName ?? "member"} status to ${membershipStatus}`);
      return;
    }

    const cleanedPhones = phones.map((p) => p.trim()).filter(Boolean);
    if (cleanedPhones.length === 0) {
      setFormError("At least one phone number is required.");
      return;
    }

    setSubmitting(true);
    const payload = {
      fullName: fullName.trim(),
      email: email.trim(),
      cnic: cnic.trim(),
      dateOfBirth,
      phones: cleanedPhones,
      planId,
      membershipStatus,
      lockerId: lockerId ? lockerId : null,
    };

    const res = editing
      ? await apiClient<MemberDTO>(dbMode, `/members/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        })
      : await apiClient<MemberDTO>(dbMode, "/members", {
          method: "POST",
          body: JSON.stringify(payload),
        });

    setSubmitting(false);

    if (!res.success) {
      setFormError(res.error?.message || "Failed to save member.");
      return;
    }

    setOpen(false);
    setEditing(null);
    await Promise.all([membersRes.refresh(), lockersRes.refresh()]);
    showToast(
      editing
        ? `Updated ${res.data?.fullName ?? "member"}`
        : `Created ${res.data?.fullName ?? "member"} in ${dbMode.toUpperCase()}`
    );
  }

  async function handleDelete() {
    if (!confirmDelete) return;
    setSubmitting(true);
    setPageError(null);
    const res = await apiClient(dbMode, `/members/${confirmDelete.id}`, {
      method: "DELETE",
    });
    setSubmitting(false);

    if (!res.success) {
      setPageError(res.error?.message || "Failed to delete member.");
      setConfirmDelete(null);
      return;
    }

    const removedName = confirmDelete.fullName;
    setConfirmDelete(null);
    await Promise.all([membersRes.refresh(), lockersRes.refresh()]);
    showToast(`Deleted member ${removedName}`);
  }

  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            Member management · {dbMode === "sql" ? "PostgreSQL" : "MongoDB"}
          </div>
          <h1>Members</h1>
          <p className="subheading">
            Superclass Person + Subclass Member, multi-valued phones, 1:1
            lockers, and StaffMember perks.
          </p>
        </div>
        <button className="button" onClick={openCreateModal}>
          ＋ Add member
        </button>
      </div>

      {(membersRes.error || pageError) && (
        <div className="alert-error" role="alert">
          <span>{pageError || membersRes.error}</span>
          <button
            className="button light"
            onClick={() => {
              setPageError(null);
              void membersRes.refresh();
            }}
          >
            Refresh
          </button>
        </div>
      )}

      <section className="stats-grid">
        {[
          ["Total members", String(rows.length)],
          [
            "Active",
            String(rows.filter((x) => x.membershipStatus === "ACTIVE").length),
          ],
          [
            "Employee perks",
            String(rows.filter((x) => x.isAlsoStaff).length),
          ],
          [
            "Expired / frozen",
            String(rows.filter((x) => x.membershipStatus !== "ACTIVE").length),
          ],
        ].map(([label, val]) => (
          <article className="stat-card" key={label}>
            <div className="stat-top">
              {label}
              <span className="stat-icon">♙</span>
            </div>
            <div className="stat-value">{val}</div>
            <div className="trend">
              Live in {dbMode === "sql" ? "PostgreSQL" : "MongoDB"}
            </div>
          </article>
        ))}
      </section>

      <section className="card table-card">
        <div className="table-toolbar">
          <h2>Member directory ({visible.length})</h2>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              className="search"
              placeholder="Search name, email, CNIC, phone"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className="engine-select"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              aria-label="Filter member status"
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="EXPIRED">EXPIRED</option>
              <option value="FROZEN">FROZEN</option>
            </select>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              {[
                "Member",
                "CNIC & Phones",
                "Plan",
                "Locker",
                "Joined",
                "Status",
                "Employee perk",
                "Actions",
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {membersRes.loading && rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="muted">
                  Loading members from {dbMode.toUpperCase()}…
                </td>
              </tr>
            ) : visible.length === 0 ? (
              <tr>
                <td colSpan={8} className="muted">
                  No matching members found.
                </td>
              </tr>
            ) : (
              visible.map((row) => (
                <tr key={row.id}>
                  <td>
                    <div className="person-cell">
                      <span className="mini-avatar">
                        {row.fullName
                          .split(" ")
                          .map((x) => x[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase()}
                      </span>
                      <span>
                        <strong>{row.fullName}</strong>
                        <br />
                        <span className="muted">{row.email}</span>
                      </span>
                    </div>
                  </td>
                  <td>
                    <div>{row.cnic}</div>
                    <span className="muted">{row.phones.join(", ")}</span>
                  </td>
                  <td>{row.planName || row.planId}</td>
                  <td>{row.lockerNumber || "—"}</td>
                  <td>{row.joinDate}</td>
                  <td>
                    <span
                      className={`badge ${
                        row.membershipStatus === "ACTIVE"
                          ? ""
                          : row.membershipStatus === "FROZEN"
                            ? "amber"
                            : "red"
                      }`}
                    >
                      {row.membershipStatus}
                    </span>
                  </td>
                  <td>
                    {row.isAlsoStaff ? (
                      <span className="badge">
                        StaffMember ({row.employeeDiscountPct ?? 0}% off)
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        className="button light"
                        onClick={() => openEditModal(row)}
                      >
                        Edit
                      </button>
                      <button
                        className="button light"
                        onClick={() => setConfirmDelete(row)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      {open && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <form className="card modal-card" onSubmit={handleSubmit}>
            <div className="card-head">
              <h2>{editing ? `Edit ${editing.fullName}` : "Add member"}</h2>
              <button
                type="button"
                className="button light"
                onClick={() => setOpen(false)}
              >
                Close
              </button>
            </div>

            {formError && (
              <div className="alert-error" role="alert">
                <span>{formError}</span>
              </div>
            )}

            {isProfileLocked && (
              <div className="alert-warn" role="status" data-testid="member-locked-banner">
                This member is currently <strong>{editing?.membershipStatus}</strong>. Profile
                fields are frozen and cannot be edited — only membership status can be changed.
              </div>
            )}

            <div className="modal-grid">
              <div className="form-control">
                <label htmlFor="m-fullName">Full name</label>
                <input
                  id="m-fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  disabled={isProfileLocked}
                  placeholder="Ayesha Khan"
                />
              </div>
              <div className="form-control">
                <label htmlFor="m-email">Email</label>
                <input
                  id="m-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  disabled={isProfileLocked}
                  placeholder="ayesha@example.com"
                />
              </div>
              <div className="form-control">
                <label htmlFor="m-cnic">CNIC (12345-1234567-1)</label>
                <input
                  id="m-cnic"
                  value={cnic}
                  onChange={(e) => setCnic(e.target.value)}
                  required
                  disabled={isProfileLocked}
                  pattern="\d{5}-\d{7}-\d"
                  placeholder="35202-1234567-1"
                />
              </div>
              <div className="form-control">
                <label htmlFor="m-dob">Date of birth</label>
                <input
                  id="m-dob"
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  required
                  disabled={isProfileLocked}
                />
              </div>
            </div>

            <div className="form-control">
              <label>Phone numbers (multi-valued)</label>
              {phones.map((p, idx) => (
                <div style={{ display: "flex", gap: 8, marginBottom: 6 }} key={idx}>
                  <input
                    value={p}
                    onChange={(e) =>
                      setPhones((prev) =>
                        prev.map((item, j) => (j === idx ? e.target.value : item))
                      )
                    }
                    placeholder="+92-300-1234567"
                    required={idx === 0}
                    disabled={isProfileLocked}
                  />
                  {phones.length > 1 && !isProfileLocked && (
                    <button
                      type="button"
                      className="button light"
                      onClick={() =>
                        setPhones((prev) => prev.filter((_, j) => j !== idx))
                      }
                    >
                      −
                    </button>
                  )}
                </div>
              ))}
              {!isProfileLocked && (
                <button
                  type="button"
                  className="button light"
                  onClick={() => setPhones((prev) => [...prev, ""])}
                >
                  ＋ Add phone
                </button>
              )}
            </div>

            <div className="modal-grid">
              <div className="form-control">
                <label htmlFor="m-plan">Membership plan</label>
                <select
                  id="m-plan"
                  value={planId}
                  onChange={(e) => setPlanId(e.target.value)}
                  required
                  disabled={isProfileLocked}
                >
                  {plans.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.planName} (Rs {pl.monthlyFee.toLocaleString()}/mo)
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-control">
                <label htmlFor="m-status">Membership status</label>
                <select
                  id="m-status"
                  value={membershipStatus}
                  onChange={(e) =>
                    setMembershipStatus(
                      e.target.value as "ACTIVE" | "EXPIRED" | "FROZEN"
                    )
                  }
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="EXPIRED">EXPIRED</option>
                  <option value="FROZEN">FROZEN</option>
                </select>
              </div>
              <div className="form-control">
                <label htmlFor="m-locker">Locker (1:1 optional)</label>
                <select
                  id="m-locker"
                  value={lockerId}
                  onChange={(e) => setLockerId(e.target.value)}
                  disabled={isProfileLocked}
                >
                  <option value="">No locker</option>
                  {availableLockers.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.lockerNumber} ({l.zone} · Rs {l.monthlyRent})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button className="button" type="submit" disabled={submitting}>
              {submitting ? "Saving…" : editing ? "Update member" : "Save member"}
            </button>
          </form>
        </div>
      )}

      {confirmDelete && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmDelete(null);
          }}
        >
          <section className="card modal-card" style={{ width: "min(440px, 100%)" }}>
            <h2>Delete {confirmDelete.fullName}?</h2>
            <p className="subheading">
              {confirmDelete.isAlsoStaff
                ? "This person is also a Staff member: only their Member role and member records will be removed."
                : "This permanently deletes this member and cascades their attendance, enrollments, and payments."}
            </p>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
                marginTop: 20,
              }}
            >
              <button
                className="button light"
                onClick={() => setConfirmDelete(null)}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                className="button danger"
                onClick={() => void handleDelete()}
                disabled={submitting}
              >
                {submitting ? "Deleting…" : "Delete member"}
              </button>
            </div>
          </section>
        </div>
      )}

      {toast && <div className="toast-banner">{toast}</div>}
    </main>
  );
}
