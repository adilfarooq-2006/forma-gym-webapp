"use client";

import { FormEvent, useMemo, useState } from "react";
import { apiClient } from "@/lib/api-client";
import { useDbMode } from "@/context/DbModeContext";
import { useGymData } from "@/hooks/useGymData";
import type { MembershipPlanDTO, StaffDTO, StaffRole } from "@/types/gym";

const ROLES: StaffRole[] = ["TRAINER", "RECEPTIONIST", "FACILITY_MANAGER"];

export default function StaffPage() {
  const { dbMode } = useDbMode();
  const staffRes = useGymData<StaffDTO[]>("/staff");
  const plansRes = useGymData<MembershipPlanDTO[]>("/plans");

  const rows = useMemo(() => staffRes.data ?? [], [staffRes.data]);
  const plans = useMemo(() => plansRes.data ?? [], [plansRes.data]);

  const [filter, setFilter] = useState<string>("ALL");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<StaffDTO | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<StaffDTO | null>(null);

  // Form fields
  const [staffRole, setStaffRole] = useState<StaffRole>("TRAINER");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [cnic, setCnic] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("1995-01-01");
  const [phones, setPhones] = useState<string[]>([""]);
  const [baseSalary, setBaseSalary] = useState("90000");
  // Trainer
  const [specialization, setSpecialization] = useState("");
  const [hourlyRate, setHourlyRate] = useState("3000");
  const [certifications, setCertifications] = useState<
    Array<{ name: string; issuedYear: string }>
  >([{ name: "", issuedYear: "2024" }]);
  // Receptionist
  const [shiftTiming, setShiftTiming] = useState<"MORNING" | "EVENING" | "NIGHT">("MORNING");
  const [deskNumber, setDeskNumber] = useState("DESK-01");
  // FacilityManager
  const [managedZone, setManagedZone] = useState("Main Floor");
  const [budgetLimit, setBudgetLimit] = useState("500000");
  // Multiple Inheritance
  const [isAlsoMember, setIsAlsoMember] = useState(false);
  const [planId, setPlanId] = useState("");
  const [employeeDiscountPct, setEmployeeDiscountPct] = useState("30");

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
    setStaffRole("TRAINER");
    setFullName("");
    setEmail("");
    setCnic("");
    setDateOfBirth("1995-01-01");
    setPhones([""]);
    setBaseSalary("90000");
    setSpecialization("");
    setHourlyRate("3000");
    setCertifications([{ name: "", issuedYear: "2024" }]);
    setShiftTiming("MORNING");
    setDeskNumber("DESK-01");
    setManagedZone("Main Floor");
    setBudgetLimit("500000");
    setIsAlsoMember(false);
    setPlanId(plans[0]?.id ?? "");
    setEmployeeDiscountPct("30");
    setFormError(null);
    setOpen(true);
  }

  function openEditModal(staff: StaffDTO) {
    setEditing(staff);
    setStaffRole(staff.staffRole);
    setFullName(staff.fullName);
    setEmail(staff.email);
    setCnic(staff.cnic);
    setDateOfBirth(staff.dateOfBirth);
    setPhones(staff.phones.length > 0 ? staff.phones : [""]);
    setBaseSalary(String(staff.baseSalary));
    setSpecialization(staff.specialization ?? "");
    setHourlyRate(staff.hourlyRate !== null && staff.hourlyRate !== undefined ? String(staff.hourlyRate) : "0");
    setCertifications(
      staff.certifications && staff.certifications.length > 0
        ? staff.certifications.map((c) => ({
            name: c.name,
            issuedYear: String(c.issuedYear),
          }))
        : [{ name: "", issuedYear: "2024" }]
    );
    setShiftTiming(staff.shiftTiming ?? "MORNING");
    setDeskNumber(staff.deskNumber ?? "DESK-01");
    setManagedZone(staff.managedZone ?? "");
    setBudgetLimit(
      staff.budgetLimit !== null && staff.budgetLimit !== undefined
        ? String(staff.budgetLimit)
        : "0"
    );
    setIsAlsoMember(staff.isAlsoMember);
    setPlanId(plans[0]?.id ?? "");
    setEmployeeDiscountPct(
      staff.employeeDiscountPct !== null && staff.employeeDiscountPct !== undefined
        ? String(staff.employeeDiscountPct)
        : "25"
    );
    setFormError(null);
    setOpen(true);
  }

  const visible = useMemo(
    () =>
      rows.filter((r) => filter === "ALL" || r.staffRole === filter),
    [rows, filter]
  );

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);

    const cleanedPhones = phones.map((p) => p.trim()).filter(Boolean);
    if (cleanedPhones.length === 0) {
      setFormError("At least one phone number is required.");
      return;
    }

    const payload: Record<string, unknown> = {
      fullName: fullName.trim(),
      email: email.trim(),
      cnic: cnic.trim(),
      dateOfBirth,
      phones: cleanedPhones,
      baseSalary: Number(baseSalary),
      staffRole,
      isAlsoMember,
      ...(isAlsoMember
        ? {
            planId: planId || plans[0]?.id,
            employeeDiscountPct: Number(employeeDiscountPct || 0),
          }
        : {}),
    };

    if (staffRole === "TRAINER") {
      payload.specialization = specialization.trim();
      payload.hourlyRate = Number(hourlyRate);
      payload.certifications = certifications
        .filter((c) => c.name.trim())
        .map((c) => ({
          name: c.name.trim(),
          issuedYear: Number(c.issuedYear || 2024),
        }));
    } else if (staffRole === "RECEPTIONIST") {
      payload.shiftTiming = shiftTiming;
      payload.deskNumber = deskNumber.trim();
    } else {
      payload.managedZone = managedZone.trim();
      payload.budgetLimit = Number(budgetLimit);
    }

    setSubmitting(true);
    const res = editing
      ? await apiClient<StaffDTO>(dbMode, `/staff/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        })
      : await apiClient<StaffDTO>(dbMode, "/staff", {
          method: "POST",
          body: JSON.stringify(payload),
        });
    setSubmitting(false);

    if (!res.success) {
      setFormError(res.error?.message || "Failed to save staff member.");
      return;
    }

    setOpen(false);
    setEditing(null);
    await staffRes.refresh();
    showToast(
      editing
        ? `Updated ${res.data?.fullName ?? "staff"}`
        : `Created ${res.data?.fullName ?? "staff"} in ${dbMode.toUpperCase()}`
    );
  }

  async function handleDelete() {
    if (!confirmDelete) return;
    setSubmitting(true);
    setPageError(null);
    const res = await apiClient(dbMode, `/staff/${confirmDelete.id}`, {
      method: "DELETE",
    });
    setSubmitting(false);

    if (!res.success) {
      setPageError(res.error?.message || "Failed to delete staff member.");
      setConfirmDelete(null);
      return;
    }

    const removedName = confirmDelete.fullName;
    setConfirmDelete(null);
    await staffRes.refresh();
    showToast(`Removed staff ${removedName}`);
  }

  function renderRoleDetail(r: StaffDTO) {
    if (r.staffRole === "TRAINER") {
      const certs =
        r.certifications && r.certifications.length > 0
          ? r.certifications.map((c) => `${c.name} (${c.issuedYear})`).join(", ")
          : "No certifications";
      return (
        <div>
          <strong>{r.specialization}</strong> · Rs {r.hourlyRate ?? 0}/hr
          <div className="muted">{certs}</div>
        </div>
      );
    }
    if (r.staffRole === "RECEPTIONIST") {
      return (
        <div>
          {r.shiftTiming} shift · {r.deskNumber}
        </div>
      );
    }
    return (
      <div>
        {r.managedZone} · Budget Rs {(r.budgetLimit ?? 0).toLocaleString()}
      </div>
    );
  }

  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            People &amp; payroll · {dbMode === "sql" ? "PostgreSQL" : "MongoDB"}
          </div>
          <h1>Staff &amp; trainers</h1>
          <p className="subheading">
            Disjoint (d) payroll roles, multi-valued certifications, and
            Multiple Inheritance (StaffMember).
          </p>
        </div>
        <button className="button" onClick={openCreateModal}>
          ＋ Add staff
        </button>
      </div>

      {(staffRes.error || pageError) && (
        <div className="alert-error" role="alert">
          <span>{pageError || staffRes.error}</span>
          <button
            className="button light"
            onClick={() => {
              setPageError(null);
              void staffRes.refresh();
            }}
          >
            Dismiss
          </button>
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        {["ALL", ...ROLES].map((r) => (
          <button
            className={`button ${filter === r ? "" : "light"}`}
            key={r}
            onClick={() => setFilter(r)}
          >
            {r.replace("_", " ")}
          </button>
        ))}
      </div>

      <section className="card table-card">
        <div className="table-toolbar">
          <h2>Team directory</h2>
          <span className="muted">{visible.length} staff records</span>
        </div>
        <table>
          <thead>
            <tr>
              {[
                "Team member",
                "Disjoint Role",
                "Salary",
                "Subtype details",
                "Multiple inheritance",
                "Actions",
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {staffRes.loading && rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted">
                  Loading staff from {dbMode.toUpperCase()}…
                </td>
              </tr>
            ) : visible.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted">
                  No staff records found for this role.
                </td>
              </tr>
            ) : (
              visible.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div className="person-cell">
                      <span className="mini-avatar">
                        {r.fullName
                          .split(" ")
                          .map((w) => w[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase()}
                      </span>
                      <span>
                        <strong>{r.fullName}</strong>
                        <br />
                        <span className="muted">{r.email}</span>
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className="badge">{r.staffRole.replace("_", " ")}</span>
                  </td>
                  <td>Rs {r.baseSalary.toLocaleString()}</td>
                  <td>{renderRoleDetail(r)}</td>
                  <td>
                    {r.isAlsoMember ? (
                      <span className="badge">
                        Also member ({r.employeeDiscountPct ?? 0}% perk)
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        className="button light"
                        onClick={() => openEditModal(r)}
                      >
                        Edit
                      </button>
                      <button
                        className="button light"
                        onClick={() => setConfirmDelete(r)}
                      >
                        Remove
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
              <h2>
                {editing ? `Edit ${editing.fullName}` : "Add staff member"}
              </h2>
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

            <div className="form-control">
              <label htmlFor="s-role">Disjoint staff role</label>
              <select
                id="s-role"
                value={staffRole}
                disabled={Boolean(editing)}
                onChange={(e) => setStaffRole(e.target.value as StaffRole)}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="modal-grid">
              <div className="form-control">
                <label htmlFor="s-name">Full name</label>
                <input
                  id="s-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
              <div className="form-control">
                <label htmlFor="s-email">Email</label>
                <input
                  id="s-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="form-control">
                <label htmlFor="s-cnic">CNIC (12345-1234567-1)</label>
                <input
                  id="s-cnic"
                  value={cnic}
                  onChange={(e) => setCnic(e.target.value)}
                  pattern="\d{5}-\d{7}-\d"
                  placeholder="35202-2200009-1"
                  required
                />
              </div>
              <div className="form-control">
                <label htmlFor="s-dob">Date of birth</label>
                <input
                  id="s-dob"
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  required
                />
              </div>
              <div className="form-control">
                <label htmlFor="s-salary">Base monthly salary (Rs)</label>
                <input
                  id="s-salary"
                  type="number"
                  min="1"
                  value={baseSalary}
                  onChange={(e) => setBaseSalary(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-control">
              <label>Phone numbers</label>
              {phones.map((p, idx) => (
                <div style={{ display: "flex", gap: 6, marginBottom: 6 }} key={idx}>
                  <input
                    value={p}
                    onChange={(e) =>
                      setPhones((prev) =>
                        prev.map((x, j) => (j === idx ? e.target.value : x))
                      )
                    }
                    placeholder="+92-300-1234567"
                    required={idx === 0}
                  />
                  {phones.length > 1 && (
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
              <button
                type="button"
                className="button light"
                onClick={() => setPhones((prev) => [...prev, ""])}
              >
                ＋ Add phone
              </button>
            </div>

            <div className="modal-grid">
              {staffRole === "TRAINER" ? (
                <>
                  <div className="form-control">
                    <label htmlFor="s-spec">Specialization</label>
                    <input
                      id="s-spec"
                      value={specialization}
                      onChange={(e) => setSpecialization(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-control">
                    <label htmlFor="s-rate">Hourly rate (Rs)</label>
                    <input
                      id="s-rate"
                      type="number"
                      min="0"
                      value={hourlyRate}
                      onChange={(e) => setHourlyRate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-control" style={{ gridColumn: "1/-1" }}>
                    <label>Trainer certifications (multi-valued)</label>
                    {certifications.map((c, i) => (
                      <div
                        key={i}
                        style={{ display: "flex", gap: 6, marginBottom: 6 }}
                      >
                        <input
                          value={c.name}
                          onChange={(e) =>
                            setCertifications((prev) =>
                              prev.map((v, j) =>
                                j === i ? { ...v, name: e.target.value } : v
                              )
                            )
                          }
                          placeholder="Certification name (e.g. NSCA-CSCS)"
                        />
                        <input
                          type="number"
                          min="1990"
                          max="2030"
                          style={{ width: 100 }}
                          value={c.issuedYear}
                          onChange={(e) =>
                            setCertifications((prev) =>
                              prev.map((v, j) =>
                                j === i
                                  ? { ...v, issuedYear: e.target.value }
                                  : v
                              )
                            )
                          }
                        />
                        <button
                          className="button light"
                          type="button"
                          onClick={() =>
                            setCertifications((prev) =>
                              prev.filter((_, j) => j !== i)
                            )
                          }
                        >
                          −
                        </button>
                      </div>
                    ))}
                    <button
                      className="button light"
                      type="button"
                      onClick={() =>
                        setCertifications((prev) => [
                          ...prev,
                          { name: "", issuedYear: "2024" },
                        ])
                      }
                    >
                      ＋ Add certification
                    </button>
                  </div>
                </>
              ) : staffRole === "RECEPTIONIST" ? (
                <>
                  <div className="form-control">
                    <label htmlFor="s-shift">Shift timing</label>
                    <select
                      id="s-shift"
                      value={shiftTiming}
                      onChange={(e) =>
                        setShiftTiming(
                          e.target.value as "MORNING" | "EVENING" | "NIGHT"
                        )
                      }
                    >
                      <option value="MORNING">MORNING</option>
                      <option value="EVENING">EVENING</option>
                      <option value="NIGHT">NIGHT</option>
                    </select>
                  </div>
                  <div className="form-control">
                    <label htmlFor="s-desk">Desk number</label>
                    <input
                      id="s-desk"
                      value={deskNumber}
                      onChange={(e) => setDeskNumber(e.target.value)}
                      required
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="form-control">
                    <label htmlFor="s-zone">Managed zone</label>
                    <input
                      id="s-zone"
                      value={managedZone}
                      onChange={(e) => setManagedZone(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-control">
                    <label htmlFor="s-budget">Budget limit (Rs)</label>
                    <input
                      id="s-budget"
                      type="number"
                      min="0"
                      value={budgetLimit}
                      onChange={(e) => setBudgetLimit(e.target.value)}
                      required
                    />
                  </div>
                </>
              )}
            </div>

            <label className="check-label">
              <input
                type="checkbox"
                checked={isAlsoMember}
                onChange={(e) => {
                  setIsAlsoMember(e.target.checked);
                  if (e.target.checked && !planId && plans[0]) {
                    setPlanId(plans[0].id);
                  }
                }}
              />
              Enroll as StaffMember too (Overlapping O + Multiple Inheritance)
            </label>

            {isAlsoMember && (
              <div className="modal-grid">
                <div className="form-control">
                  <label htmlFor="s-plan">Membership plan</label>
                  <select
                    id="s-plan"
                    value={planId || plans[0]?.id || ""}
                    onChange={(e) => setPlanId(e.target.value)}
                    required
                  >
                    {plans.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {pl.planName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-control">
                  <label htmlFor="s-discount">Employee discount %</label>
                  <input
                    id="s-discount"
                    type="number"
                    min="0"
                    max="100"
                    value={employeeDiscountPct}
                    onChange={(e) => setEmployeeDiscountPct(e.target.value)}
                    required
                  />
                </div>
              </div>
            )}

            <button className="button" type="submit" disabled={submitting}>
              {submitting
                ? "Saving…"
                : editing
                  ? "Update staff member"
                  : "Save staff member"}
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
            <h2>Remove {confirmDelete.fullName}?</h2>
            <p className="subheading">
              {confirmDelete.isAlsoMember
                ? "Only their Staff role will be removed; their overlapping Member record stays intact."
                : "Trainers assigned to active workout classes cannot be deleted (409 conflict)."}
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
                {submitting ? "Removing…" : "Remove staff"}
              </button>
            </div>
          </section>
        </div>
      )}

      {toast && <div className="toast-banner">{toast}</div>}
    </main>
  );
}
