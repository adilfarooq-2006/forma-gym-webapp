"use client";

import { FormEvent, useMemo, useState } from "react";
import { apiClient } from "@/lib/api-client";
import { useDbMode } from "@/context/DbModeContext";
import { useGymData } from "@/hooks/useGymData";
import type {
  CorporateSponsorDTO,
  GenerateMonthlyFeesResultDTO,
  MemberDTO,
  MembershipPlanDTO,
  PayerType,
  PaymentDTO,
  PaymentMethod,
  PaymentStatus,
} from "@/types/gym";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const PAYMENT_METHODS: PaymentMethod[] = [
  "CASH",
  "CARD",
  "BANK_TRANSFER",
  "RAAST",
];

export default function PaymentsPage() {
  const { dbMode } = useDbMode();

  const [filterMonth, setFilterMonth] = useState<string>("ALL");
  const [filterYear, setFilterYear] = useState<string>("");
  const [filterStatus, setFilterStatus] = useState<string>("ALL");

  const paymentsPath = useMemo(() => {
    const qs = new URLSearchParams();
    if (filterMonth !== "ALL") qs.set("month", filterMonth);
    if (filterYear.trim()) qs.set("year", filterYear.trim());
    if (filterStatus !== "ALL") qs.set("status", filterStatus);
    const q = qs.toString();
    return q ? `/payments?${q}` : "/payments";
  }, [filterMonth, filterYear, filterStatus]);

  const paymentsRes = useGymData<PaymentDTO[]>(paymentsPath);
  const sponsorsRes = useGymData<CorporateSponsorDTO[]>("/sponsors");
  const membersRes = useGymData<MemberDTO[]>("/members");
  const plansRes = useGymData<MembershipPlanDTO[]>("/plans");

  const rows = useMemo(() => paymentsRes.data ?? [], [paymentsRes.data]);
  const sponsors = useMemo(() => sponsorsRes.data ?? [], [sponsorsRes.data]);
  const members = useMemo(() => membersRes.data ?? [], [membersRes.data]);
  const plans = useMemo(() => plansRes.data ?? [], [plansRes.data]);

  const [tab, setTab] = useState<"Payments" | "Sponsors">("Payments");

  // Generate Monthly Fees Modal
  const [genOpen, setGenOpen] = useState(false);
  const [genMonth, setGenMonth] = useState<number>(12);
  const [genYear, setGenYear] = useState<string>("2026");

  // Manage Payment Modal
  const [managingPayment, setManagingPayment] = useState<PaymentDTO | null>(
    null
  );
  const [manageStatus, setManageStatus] = useState<PaymentStatus>("PAID");
  const [manageMethod, setManageMethod] = useState<PaymentMethod>("CARD");

  // Custom Record Payment / Sponsor Modal
  const [open, setOpen] = useState(false);
  const [payerType, setPayerType] = useState<PayerType>("MEMBER");
  const [payerEntityId, setPayerEntityId] = useState("");
  const [planId, setPlanId] = useState("");
  const [billingMonth, setBillingMonth] = useState<number>(12);
  const [billingYear, setBillingYear] = useState<string>("2026");
  const [amount, setAmount] = useState("7500");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CARD");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("PAID");

  // Sponsor form
  const [editingSponsor, setEditingSponsor] =
    useState<CorporateSponsorDTO | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [taxId, setTaxId] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2800);
  }

  function formatPeriod(m: number, y: number) {
    const label = MONTHS[m - 1] ? MONTHS[m - 1].slice(0, 3) : String(m);
    return `${label} ${y}`;
  }

  function openGenerateModal() {
    setModalError(null);
    setGenMonth(new Date().getMonth() + 1);
    setGenYear(String(new Date().getFullYear()));
    setGenOpen(true);
  }

  function openManageModal(p: PaymentDTO) {
    setModalError(null);
    setManagingPayment(p);
    setManageStatus(p.status);
    setManageMethod(p.paymentMethod ?? "CARD");
  }

  function openPaymentModal() {
    setModalError(null);
    setPayerType("MEMBER");
    setPayerEntityId(members[0]?.id ?? "");
    setPlanId(plans[0]?.id ?? "");
    setBillingMonth(new Date().getMonth() + 1);
    setBillingYear(String(new Date().getFullYear()));
    setAmount(String(plans[0]?.monthlyFee ?? 5000));
    setPaymentMethod("CARD");
    setPaymentStatus("PAID");
    setOpen(true);
  }

  function openSponsorModal(sponsor?: CorporateSponsorDTO) {
    setModalError(null);
    if (sponsor) {
      setEditingSponsor(sponsor);
      setCompanyName(sponsor.companyName);
      setContactEmail(sponsor.contactEmail);
      setContactPhone(sponsor.contactPhone);
      setTaxId(sponsor.taxId);
    } else {
      setEditingSponsor(null);
      setCompanyName("");
      setContactEmail("");
      setContactPhone("");
      setTaxId("");
    }
    setOpen(true);
  }

  async function handleGenerateFees(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setModalError(null);
    setSubmitting(true);

    const res = await apiClient<GenerateMonthlyFeesResultDTO>(
      dbMode,
      "/payments/generate",
      {
        method: "POST",
        body: JSON.stringify({
          billingMonth: Number(genMonth),
          billingYear: Number(genYear),
        }),
      }
    );
    setSubmitting(false);

    if (!res.success || !res.data) {
      setModalError(res.error?.message || "Failed to generate monthly fees.");
      return;
    }

    setGenOpen(false);
    await paymentsRes.refresh();
    showToast(
      `Generated ${res.data.generatedCount} UNPAID fees for ${MONTHS[res.data.billingMonth - 1]} ${res.data.billingYear}`
    );
  }

  async function handleSaveManagePayment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!managingPayment) return;
    setModalError(null);
    setSubmitting(true);

    const res = await apiClient<PaymentDTO>(
      dbMode,
      `/payments/${managingPayment.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          status: manageStatus,
          paymentMethod: manageStatus === "PAID" ? manageMethod : null,
        }),
      }
    );
    setSubmitting(false);

    if (!res.success) {
      setModalError(res.error?.message || "Failed to update payment.");
      return;
    }

    setManagingPayment(null);
    await paymentsRes.refresh();
    showToast(
      manageStatus === "PAID"
        ? `Payment marked PAID via ${manageMethod}`
        : "Payment marked UNPAID"
    );
  }

  async function handleDeleteManagedPayment() {
    if (!managingPayment) return;
    setModalError(null);
    setSubmitting(true);
    const res = await apiClient(dbMode, `/payments/${managingPayment.id}`, {
      method: "DELETE",
    });
    setSubmitting(false);

    if (!res.success) {
      setModalError(res.error?.message || "Failed to delete payment.");
      return;
    }

    setManagingPayment(null);
    await paymentsRes.refresh();
    showToast("Payment deleted");
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setModalError(null);
    setSubmitting(true);

    if (tab === "Sponsors") {
      const payload = {
        companyName: companyName.trim(),
        contactEmail: contactEmail.trim(),
        contactPhone: contactPhone.trim(),
        taxId: taxId.trim(),
      };
      const res = editingSponsor
        ? await apiClient<CorporateSponsorDTO>(
            dbMode,
            `/sponsors/${editingSponsor.id}`,
            { method: "PATCH", body: JSON.stringify(payload) }
          )
        : await apiClient<CorporateSponsorDTO>(dbMode, "/sponsors", {
            method: "POST",
            body: JSON.stringify(payload),
          });
      setSubmitting(false);
      if (!res.success) {
        setModalError(res.error?.message || "Failed to save sponsor.");
        return;
      }
      setOpen(false);
      setEditingSponsor(null);
      await sponsorsRes.refresh();
      showToast(editingSponsor ? "Sponsor updated" : "Sponsor added");
      return;
    }

    const chosenEntity =
      payerEntityId ||
      (payerType === "MEMBER" ? members[0]?.id : sponsors[0]?.id);
    const chosenPlan = planId || plans[0]?.id;

    const res = await apiClient<PaymentDTO>(dbMode, "/payments", {
      method: "POST",
      body: JSON.stringify({
        payerType,
        payerEntityId: chosenEntity,
        planId: chosenPlan,
        billingMonth: Number(billingMonth),
        billingYear: Number(billingYear),
        amount: Number(amount),
        paymentMethod: paymentStatus === "PAID" ? paymentMethod : null,
        status: paymentStatus,
      }),
    });
    setSubmitting(false);

    if (!res.success) {
      setModalError(res.error?.message || "Failed to record payment.");
      return;
    }

    setOpen(false);
    await paymentsRes.refresh();
    showToast("Payment recorded");
  }

  async function deleteSponsor(id: string) {
    setPageError(null);
    const res = await apiClient(dbMode, `/sponsors/${id}`, {
      method: "DELETE",
    });
    if (!res.success) {
      setPageError(res.error?.message || "Failed to delete sponsor.");
      return;
    }
    await Promise.all([sponsorsRes.refresh(), paymentsRes.refresh()]);
    showToast("Corporate sponsor deleted");
  }

  const paidCount = rows.filter((r) => r.status === "PAID").length;
  const unpaidCount = rows.filter((r) => r.status === "UNPAID").length;

  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            Revenue operations · {dbMode === "sql" ? "PostgreSQL" : "MongoDB"}
          </div>
          <h1>Payments &amp; sponsors</h1>
          <p className="subheading">
            Monthly recurring fee generation (unique per payer/month/year),
            Union Payers, and PAID / UNPAID payment management.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {tab === "Payments" && (
            <button className="button" onClick={openGenerateModal}>
              ＋ Generate monthly fees
            </button>
          )}
          <button
            className={tab === "Sponsors" ? "button" : "button light"}
            onClick={() =>
              tab === "Sponsors" ? openSponsorModal() : openPaymentModal()
            }
          >
            ＋ {tab === "Sponsors" ? "Add sponsor" : "Record custom payment"}
          </button>
        </div>
      </div>

      {(paymentsRes.error || sponsorsRes.error || pageError) && (
        <div className="alert-error" role="alert">
          <span>{pageError || paymentsRes.error || sponsorsRes.error}</span>
          <button className="button light" onClick={() => setPageError(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 18 }}>
        <button
          className={`button ${tab === "Payments" ? "" : "light"}`}
          onClick={() => setTab("Payments")}
        >
          Payments ({rows.length})
        </button>
        <button
          className={`button ${tab === "Sponsors" ? "" : "light"}`}
          onClick={() => setTab("Sponsors")}
        >
          Corporate sponsors ({sponsors.length})
        </button>
      </div>

      {tab === "Payments" ? (
        <section className="card table-card">
          <div className="table-toolbar" style={{ flexWrap: "wrap", gap: 10 }}>
            <div>
              <h2>Payment ledger</h2>
              <span className="muted">
                {paidCount} PAID · {unpaidCount} UNPAID
              </span>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <select
                className="engine-select"
                aria-label="Filter billing month"
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
              >
                <option value="ALL">All months</option>
                {MONTHS.map((m, idx) => (
                  <option key={m} value={String(idx + 1)}>
                    {m}
                  </option>
                ))}
              </select>
              <input
                className="search"
                style={{ minWidth: 95, width: 100 }}
                type="number"
                placeholder="Year"
                aria-label="Filter billing year"
                value={filterYear}
                onChange={(e) => setFilterYear(e.target.value)}
              />
              <select
                className="engine-select"
                aria-label="Filter payment status"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
              >
                <option value="ALL">All statuses</option>
                <option value="PAID">PAID</option>
                <option value="UNPAID">UNPAID</option>
              </select>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                {[
                  "Payer",
                  "Union Type",
                  "Billing Period",
                  "Plan",
                  "Amount",
                  "Method",
                  "Status",
                  "Actions",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="muted">
                    No payment records match the selected filters.
                  </td>
                </tr>
              ) : (
                rows.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.payerDisplayName || p.payerId}</strong>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          p.payerType === "CORPORATE_SPONSOR" ? "sql" : "mongo"
                        }`}
                      >
                        {p.payerType}
                      </span>
                    </td>
                    <td>{formatPeriod(p.billingMonth, p.billingYear)}</td>
                    <td>{p.planName || p.planId}</td>
                    <td>Rs {p.amount.toLocaleString()}</td>
                    <td>{p.paymentMethod || "—"}</td>
                    <td>
                      <span
                        className={`badge ${p.status === "PAID" ? "" : "amber"}`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td>
                      <button
                        className="button light"
                        onClick={() => openManageModal(p)}
                      >
                        Manage payment
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      ) : (
        <section className="card table-card">
          <div className="table-toolbar">
            <h2>Corporate sponsors</h2>
            <span className="muted">Union payer entities</span>
          </div>
          <table>
            <thead>
              <tr>
                {["Company", "Contact email", "Phone", "Tax ID", "Actions"].map(
                  (x) => (
                    <th key={x}>{x}</th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {sponsors.map((s) => (
                <tr key={s.id}>
                  <td>
                    <strong>{s.companyName}</strong>
                  </td>
                  <td>{s.contactEmail}</td>
                  <td>{s.contactPhone}</td>
                  <td>{s.taxId}</td>
                  <td>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        className="button light"
                        onClick={() => openSponsorModal(s)}
                      >
                        Edit
                      </button>
                      <button
                        className="button light"
                        onClick={() => void deleteSponsor(s.id)}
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
      )}

      {genOpen && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setGenOpen(false);
          }}
        >
          <form
            className="card modal-card"
            style={{ width: "min(480px, 100%)" }}
            onSubmit={handleGenerateFees}
          >
            <div className="card-head">
              <h2>Generate monthly fees</h2>
              <button
                className="button light"
                type="button"
                onClick={() => setGenOpen(false)}
              >
                Close
              </button>
            </div>
            <p className="subheading">
              Generates one <strong>UNPAID</strong> invoice per ACTIVE member
              for the selected month and year (applying StaffMember discounts).
              A database unique constraint prevents generating fees twice for the
              same month.
            </p>
            {modalError && (
              <div className="alert-error" role="alert" style={{ marginTop: 12 }}>
                <span>{modalError}</span>
              </div>
            )}
            <div className="modal-grid" style={{ marginTop: 14 }}>
              <div className="form-control">
                <label htmlFor="gen-month">Billing month</label>
                <select
                  id="gen-month"
                  value={genMonth}
                  onChange={(e) => setGenMonth(Number(e.target.value))}
                >
                  {MONTHS.map((m, idx) => (
                    <option key={m} value={idx + 1}>
                      {m} ({idx + 1})
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-control">
                <label htmlFor="gen-year">Billing year</label>
                <input
                  id="gen-year"
                  type="number"
                  min="2000"
                  max="2100"
                  value={genYear}
                  onChange={(e) => setGenYear(e.target.value)}
                  required
                />
              </div>
            </div>
            <button className="button" type="submit" disabled={submitting}>
              {submitting ? "Generating…" : "Generate monthly fees"}
            </button>
          </form>
        </div>
      )}

      {managingPayment && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setManagingPayment(null);
          }}
        >
          <form
            className="card modal-card"
            style={{ width: "min(480px, 100%)" }}
            onSubmit={handleSaveManagePayment}
          >
            <div className="card-head">
              <h2>Manage payment</h2>
              <button
                className="button light"
                type="button"
                onClick={() => setManagingPayment(null)}
              >
                Close
              </button>
            </div>
            <p className="subheading">
              <strong>
                {managingPayment.payerDisplayName || managingPayment.payerId}
              </strong>{" "}
              ·{" "}
              {formatPeriod(
                managingPayment.billingMonth,
                managingPayment.billingYear
              )}{" "}
              · Rs {managingPayment.amount.toLocaleString()}
            </p>
            {modalError && (
              <div className="alert-error" role="alert" style={{ marginTop: 12 }}>
                <span>{modalError}</span>
              </div>
            )}
            <div className="modal-grid" style={{ marginTop: 14 }}>
              <div className="form-control">
                <label htmlFor="mp-status">Payment status</label>
                <select
                  id="mp-status"
                  value={manageStatus}
                  onChange={(e) =>
                    setManageStatus(e.target.value as PaymentStatus)
                  }
                >
                  <option value="PAID">PAID</option>
                  <option value="UNPAID">UNPAID</option>
                </select>
              </div>
              <div className="form-control">
                <label htmlFor="mp-method">Payment method</label>
                <select
                  id="mp-method"
                  value={manageMethod}
                  disabled={manageStatus === "UNPAID"}
                  onChange={(e) =>
                    setManageMethod(e.target.value as PaymentMethod)
                  }
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 8,
                marginTop: 8,
              }}
            >
              <button
                type="button"
                className="button danger"
                onClick={() => void handleDeleteManagedPayment()}
                disabled={submitting}
              >
                Delete record
              </button>
              <button className="button" type="submit" disabled={submitting}>
                {submitting ? "Saving…" : "Save payment status"}
              </button>
            </div>
          </form>
        </div>
      )}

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
                {tab === "Sponsors"
                  ? editingSponsor
                    ? `Edit ${editingSponsor.companyName}`
                    : "Add corporate sponsor"
                  : "Record custom payment"}
              </h2>
              <button
                className="button light"
                type="button"
                onClick={() => setOpen(false)}
              >
                Close
              </button>
            </div>

            {modalError && (
              <div className="alert-error" role="alert">
                <span>{modalError}</span>
              </div>
            )}

            {tab === "Sponsors" ? (
              <>
                <div className="form-control">
                  <label htmlFor="sp-name">Company name</label>
                  <input
                    id="sp-name"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    required
                  />
                </div>
                <div className="form-control">
                  <label htmlFor="sp-email">Contact email</label>
                  <input
                    id="sp-email"
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="modal-grid">
                  <div className="form-control">
                    <label htmlFor="sp-phone">Contact phone</label>
                    <input
                      id="sp-phone"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-control">
                    <label htmlFor="sp-tax">Tax ID</label>
                    <input
                      id="sp-tax"
                      value={taxId}
                      onChange={(e) => setTaxId(e.target.value)}
                      required
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="form-control">
                  <label>Union payer type</label>
                  <div style={{ display: "flex", gap: 16 }}>
                    <label
                      style={{ display: "flex", gap: 6, alignItems: "center" }}
                    >
                      <input
                        type="radio"
                        checked={payerType === "MEMBER"}
                        onChange={() => {
                          setPayerType("MEMBER");
                          setPayerEntityId(members[0]?.id ?? "");
                        }}
                      />
                      Member
                    </label>
                    <label
                      style={{ display: "flex", gap: 6, alignItems: "center" }}
                    >
                      <input
                        type="radio"
                        checked={payerType === "CORPORATE_SPONSOR"}
                        onChange={() => {
                          setPayerType("CORPORATE_SPONSOR");
                          setPayerEntityId(sponsors[0]?.id ?? "");
                        }}
                      />
                      Corporate sponsor
                    </label>
                  </div>
                </div>

                <div className="form-control">
                  <label htmlFor="pay-entity">
                    {payerType === "MEMBER" ? "Member" : "Corporate sponsor"}
                  </label>
                  <select
                    id="pay-entity"
                    value={payerEntityId}
                    onChange={(e) => setPayerEntityId(e.target.value)}
                    required
                  >
                    {payerType === "MEMBER"
                      ? members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.fullName} ({m.email})
                          </option>
                        ))
                      : sponsors.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.companyName} ({s.taxId})
                          </option>
                        ))}
                  </select>
                </div>

                <div className="modal-grid">
                  <div className="form-control">
                    <label htmlFor="pay-month">Billing month</label>
                    <select
                      id="pay-month"
                      value={billingMonth}
                      onChange={(e) => setBillingMonth(Number(e.target.value))}
                    >
                      {MONTHS.map((m, idx) => (
                        <option key={m} value={idx + 1}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-control">
                    <label htmlFor="pay-year">Billing year</label>
                    <input
                      id="pay-year"
                      type="number"
                      min="2000"
                      max="2100"
                      value={billingYear}
                      onChange={(e) => setBillingYear(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-control">
                    <label htmlFor="pay-plan">Membership plan</label>
                    <select
                      id="pay-plan"
                      value={planId}
                      onChange={(e) => {
                        setPlanId(e.target.value);
                        const pl = plans.find((x) => x.id === e.target.value);
                        if (pl) setAmount(String(pl.monthlyFee));
                      }}
                      required
                    >
                      {plans.map((pl) => (
                        <option key={pl.id} value={pl.id}>
                          {pl.planName} (Rs {pl.monthlyFee.toLocaleString()})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-control">
                    <label htmlFor="pay-amount">Amount (Rs)</label>
                    <input
                      id="pay-amount"
                      type="number"
                      min="1"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-control">
                    <label htmlFor="pay-status">Status</label>
                    <select
                      id="pay-status"
                      value={paymentStatus}
                      onChange={(e) =>
                        setPaymentStatus(e.target.value as PaymentStatus)
                      }
                    >
                      <option value="PAID">PAID</option>
                      <option value="UNPAID">UNPAID</option>
                    </select>
                  </div>
                  <div className="form-control">
                    <label htmlFor="pay-method">Payment method</label>
                    <select
                      id="pay-method"
                      value={paymentMethod}
                      disabled={paymentStatus === "UNPAID"}
                      onChange={(e) =>
                        setPaymentMethod(e.target.value as PaymentMethod)
                      }
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </>
            )}

            <button className="button" type="submit" disabled={submitting}>
              {submitting
                ? "Saving…"
                : tab === "Sponsors"
                  ? "Save sponsor"
                  : "Save payment"}
            </button>
          </form>
        </div>
      )}

      {toast && <div className="toast-banner">{toast}</div>}
    </main>
  );
}
