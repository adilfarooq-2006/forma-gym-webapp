"use client";

import { FormEvent, useMemo, useState } from "react";
import { apiClient } from "@/lib/api-client";
import { useDbMode, type DbEngine } from "@/context/DbModeContext";
import { useGymData } from "@/hooks/useGymData";
import type {
  ClassEnrollmentDTO,
  MemberDTO,
  StaffDTO,
  WorkoutClassDTO,
} from "@/types/gym";

export default function ClassesPage() {
  const { dbMode } = useDbMode();
  const classesRes = useGymData<WorkoutClassDTO[]>("/classes");
  const trainersRes = useGymData<StaffDTO[]>("/staff?role=TRAINER");
  const membersRes = useGymData<MemberDTO[]>("/members");

  const rows = useMemo(() => classesRes.data ?? [], [classesRes.data]);
  const trainers = useMemo(() => trainersRes.data ?? [], [trainersRes.data]);
  const members = useMemo(() => membersRes.data ?? [], [membersRes.data]);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<WorkoutClassDTO | null>(null);
  const [selectedClass, setSelectedClass] = useState<{
    id: string;
    engine: DbEngine;
  } | null>(null);
  const [enrollments, setEnrollments] = useState<ClassEnrollmentDTO[]>([]);
  const [enrollLoading, setEnrollLoading] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const activeMemberId = members.some((m) => m.id === selectedMemberId)
    ? selectedMemberId
    : (members[0]?.id ?? "");

  // Form fields
  const [className, setClassName] = useState("");
  const [category, setCategory] = useState<
    "STRENGTH" | "CARDIO" | "HIIT" | "YOGA"
  >("STRENGTH");
  const [trainerId, setTrainerId] = useState("");
  const [scheduleDay, setScheduleDay] = useState("Monday");
  const [startTime, setStartTime] = useState("18:00");
  const [maxCapacity, setMaxCapacity] = useState("20");

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const selectedClassId =
    selectedClass?.engine === dbMode ? selectedClass.id : null;

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2500);
  }

  function openCreateModal() {
    setEditing(null);
    setClassName("");
    setCategory("STRENGTH");
    setTrainerId(trainers[0]?.id ?? "");
    setScheduleDay("Monday");
    setStartTime("18:00");
    setMaxCapacity("20");
    setFormError(null);
    setOpen(true);
  }

  function openEditModal(cls: WorkoutClassDTO) {
    setEditing(cls);
    setClassName(cls.className);
    setCategory(cls.category);
    setTrainerId(cls.trainerId);
    setScheduleDay(cls.scheduleDay);
    setStartTime(cls.startTime);
    setMaxCapacity(String(cls.maxCapacity));
    setFormError(null);
    setOpen(true);
  }

  async function loadEnrollments(classId: string) {
    setEnrollLoading(true);
    setPageError(null);
    const res = await apiClient<ClassEnrollmentDTO[]>(
      dbMode,
      `/enrollments?classId=${encodeURIComponent(classId)}`
    );
    setEnrollLoading(false);
    if (res.success && res.data) {
      setEnrollments(res.data);
    } else {
      setPageError(res.error?.message || "Failed to load class enrollments.");
    }
  }

  async function toggleEnrollments(classId: string) {
    if (selectedClassId === classId) {
      setSelectedClass(null);
      setEnrollments([]);
      return;
    }
    setSelectedClass({ id: classId, engine: dbMode });
    await loadEnrollments(classId);
  }

  async function handleSaveClass(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);

    const payload = {
      className: className.trim(),
      category,
      trainerId: trainerId || trainers[0]?.id,
      scheduleDay,
      startTime,
      maxCapacity: Number(maxCapacity),
    };

    const res = editing
      ? await apiClient<WorkoutClassDTO>(dbMode, `/classes/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        })
      : await apiClient<WorkoutClassDTO>(dbMode, "/classes", {
          method: "POST",
          body: JSON.stringify(payload),
        });
    setSubmitting(false);

    if (!res.success) {
      setFormError(res.error?.message || "Failed to save workout class.");
      return;
    }

    setOpen(false);
    setEditing(null);
    await classesRes.refresh();
    showToast(editing ? "Class updated" : "Class created");
  }

  async function handleDeleteClass(cls: WorkoutClassDTO) {
    setPageError(null);
    const res = await apiClient(dbMode, `/classes/${cls.id}`, {
      method: "DELETE",
    });
    if (!res.success) {
      setPageError(res.error?.message || "Failed to delete workout class.");
      return;
    }
    if (selectedClassId === cls.id) {
      setSelectedClass(null);
      setEnrollments([]);
    }
    await classesRes.refresh();
    showToast(`Deleted class ${cls.className}`);
  }

  async function handleEnroll(classId: string) {
    if (!activeMemberId) return;
    setPageError(null);
    const res = await apiClient<ClassEnrollmentDTO>(dbMode, "/enrollments", {
      method: "POST",
      body: JSON.stringify({ memberId: activeMemberId, classId }),
    });
    if (!res.success) {
      setPageError(res.error?.message || "Failed to enroll member.");
      return;
    }
    await Promise.all([classesRes.refresh(), loadEnrollments(classId)]);
    showToast("Member enrolled in class");
  }

  async function handleDrop(memberId: string, classId: string) {
    setPageError(null);
    const res = await apiClient(
      dbMode,
      `/enrollments?memberId=${encodeURIComponent(memberId)}&classId=${encodeURIComponent(classId)}`,
      { method: "DELETE" }
    );
    if (!res.success) {
      setPageError(res.error?.message || "Failed to drop enrollment.");
      return;
    }
    await Promise.all([classesRes.refresh(), loadEnrollments(classId)]);
    showToast("Enrollment dropped");
  }

  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            Group training · {dbMode === "sql" ? "PostgreSQL" : "MongoDB"}
          </div>
          <h1>Classes &amp; schedules</h1>
          <p className="subheading">
            Workout classes led by Trainers and M:N member enrollments with
            capacity enforcement.
          </p>
        </div>
        <button className="button" onClick={openCreateModal}>
          ＋ Create class
        </button>
      </div>

      {(classesRes.error || pageError) && (
        <div className="alert-error" role="alert">
          <span>{pageError || classesRes.error}</span>
          <button
            className="button light"
            onClick={() => {
              setPageError(null);
              void classesRes.refresh();
            }}
          >
            Dismiss
          </button>
        </div>
      )}

      {classesRes.loading && rows.length === 0 ? (
        <p className="muted">Loading workout classes…</p>
      ) : (
        <div className="content-grid">
          {rows.map((c) => {
            const count = c.enrolledCount ?? 0;
            const isSelected = selectedClassId === c.id;
            return (
              <article className="card feature-card" key={c.id}>
                <div className="stat-top">
                  <span className="badge">{c.category}</span>
                  <span className="muted">
                    {c.scheduleDay} · {c.startTime}
                  </span>
                </div>
                <h3>{c.className}</h3>
                <p>
                  Trainer: {c.trainerName || `Trainer #${c.trainerId}`}
                  <br />
                  Enrollment: {count} / {c.maxCapacity}
                </p>
                <div
                  style={{
                    height: 7,
                    borderRadius: 8,
                    background: "#edf0ed",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${Math.min(100, (count / Math.max(1, c.maxCapacity)) * 100)}%`,
                      background: count >= c.maxCapacity ? "#d97706" : "#258953",
                    }}
                  />
                </div>
                <div style={{ display: "flex", gap: 7, marginTop: 16, flexWrap: "wrap" }}>
                  <button
                    className="button light"
                    onClick={() => void toggleEnrollments(c.id)}
                  >
                    {isSelected ? "Hide enrollments" : "Manage enrollments"}
                  </button>
                  <button
                    className="button light"
                    onClick={() => openEditModal(c)}
                  >
                    Edit
                  </button>
                  <button
                    className="button light"
                    onClick={() => void handleDeleteClass(c)}
                  >
                    Delete
                  </button>
                </div>

                {isSelected && (
                  <div
                    style={{
                      marginTop: 14,
                      borderTop: "1px solid #e7ece8",
                      paddingTop: 12,
                    }}
                  >
                    <strong>Enrolled members</strong>
                    {enrollLoading ? (
                      <p className="muted">Loading roster…</p>
                    ) : enrollments.length === 0 ? (
                      <p className="muted">No members enrolled yet.</p>
                    ) : (
                      enrollments.map((enr) => (
                        <div
                          key={`${enr.memberId}-${enr.classId}`}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: "8px 0",
                            borderBottom: "1px solid #f1f4f2",
                          }}
                        >
                          <span>
                            {enr.memberName || `Member #${enr.memberId}`}{" "}
                            <span className="muted">({enr.status})</span>
                          </span>
                          <button
                            className="button light"
                            onClick={() =>
                              void handleDrop(enr.memberId, enr.classId)
                            }
                          >
                            Drop
                          </button>
                        </div>
                      ))
                    )}

                    <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
                      <select
                        className="engine-select"
                        style={{ flex: 1 }}
                        value={activeMemberId}
                        onChange={(e) => setSelectedMemberId(e.target.value)}
                      >
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.fullName}
                          </option>
                        ))}
                      </select>
                      <button
                        className="button"
                        onClick={() => void handleEnroll(c.id)}
                        disabled={!activeMemberId}
                      >
                        Enroll
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {open && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <form className="card modal-card" onSubmit={handleSaveClass}>
            <div className="card-head">
              <h2>
                {editing ? `Edit ${editing.className}` : "Create workout class"}
              </h2>
              <button
                className="button light"
                type="button"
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

            <div className="modal-grid">
              <div className="form-control">
                <label htmlFor="c-name">Class name</label>
                <input
                  id="c-name"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  required
                />
              </div>
              <div className="form-control">
                <label htmlFor="c-cat">Category</label>
                <select
                  id="c-cat"
                  value={category}
                  onChange={(e) =>
                    setCategory(
                      e.target.value as "STRENGTH" | "CARDIO" | "HIIT" | "YOGA"
                    )
                  }
                >
                  <option value="STRENGTH">STRENGTH</option>
                  <option value="CARDIO">CARDIO</option>
                  <option value="HIIT">HIIT</option>
                  <option value="YOGA">YOGA</option>
                </select>
              </div>
              <div className="form-control">
                <label htmlFor="c-trainer">Trainer</label>
                <select
                  id="c-trainer"
                  value={trainerId || trainers[0]?.id || ""}
                  onChange={(e) => setTrainerId(e.target.value)}
                  required
                >
                  {trainers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName} ({t.specialization || "Trainer"})
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-control">
                <label htmlFor="c-day">Schedule day</label>
                <select
                  id="c-day"
                  value={scheduleDay}
                  onChange={(e) => setScheduleDay(e.target.value)}
                >
                  {[
                    "Monday",
                    "Tuesday",
                    "Wednesday",
                    "Thursday",
                    "Friday",
                    "Saturday",
                    "Sunday",
                  ].map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-control">
                <label htmlFor="c-time">Start time</label>
                <input
                  id="c-time"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                />
              </div>
              <div className="form-control">
                <label htmlFor="c-cap">Maximum capacity</label>
                <input
                  id="c-cap"
                  type="number"
                  min="1"
                  value={maxCapacity}
                  onChange={(e) => setMaxCapacity(e.target.value)}
                  required
                />
              </div>
            </div>

            <button className="button" type="submit" disabled={submitting}>
              {submitting ? "Saving…" : editing ? "Update class" : "Save class"}
            </button>
          </form>
        </div>
      )}

      {toast && <div className="toast-banner">{toast}</div>}
    </main>
  );
}
