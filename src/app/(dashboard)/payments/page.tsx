"use client";

import { FormEvent, useMemo, useState } from "react";
import { apiClient } from "@/lib/api-client";
import { useDbMode } from "@/context/DbModeContext";
import { useGymData } from "@/hooks/useGymData";
import type {
  CorporateSponsorDTO,
  MemberDTO,
  MembershipPlanDTO,
  PayerType,
  PaymentDTO,
} from "@/types/gym";

export default function PaymentsPage() {
  const { dbMode } = useDbMode();
  const paymentsRes = useGymData<PaymentDTO[]>("/payments");
  const sponsorsRes = useGymData<CorporateSponsorDTO[]>("/sponsors");
  const membersRes = useGymData<MemberDTO[]>("/members");
  const plansRes = useGymData<MembershipPlanDTO[]>("/plans");

  const rows = useMemo(() => paymentsRes.data ?? [], [paymentsRes.data]);
  const sponsors = useMemo(() => sponsorsRes.data ?? [], [sponsorsRes.data]);
  const members = useMemo(() => membersRes.data ?? [], [membersRes.data]);
  const plans = useMemo(() => plansRes.data ?? [], [plansRes.data]);

  const [tab, setTab] = useState<"Payments" | "Sponsors">("Payments");
  const [open, setOpen] = useState(false);

  // Payment form
  const [payerType, setPayerType] = useState<PayerType>("MEMBER");
  const [payerEntityId, setPayerEntityId] = useState("");
  const [planId, setPlanId] = useState("");
  const [amount, setAmount] = useState("7500");
  const [paymentMethod, setPaymentMethod] = useState<
    "CASH" | "CARD" | "BANK_TRANSFER" | "RAAST"
  >("CARD");
  const [paymentStatus, setPaymentStatus] = useState<
    "PAID" | "PENDING" | "REFUNDED"
  >("PAID");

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
    window.setTimeout(() => setToast(null), 2500);
  }

  function openPaymentModal() {
    setModalError(null);
    setPayerType("MEMBER");
    setPayerEntityId(members[0]?.id ?? "");
    setPlanId(plans[0]?.id ?? "");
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
        amount: Number(amount),
        paymentMethod,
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

  async function updateStatus(
    payment: PaymentDTO,
    nextStatus: "PAID" | "PENDING" | "REFUNDED"
  ) {
    setPageError(null);
    const res = await apiClient<PaymentDTO>(
      dbMode,
      `/payments/${payment.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      }
    );
    if (!res.success) {
      setPageError(res.error?.message || "Failed to update payment status.");
      return;
    }
    await paymentsRes.refresh();
    showToast(`Payment marked ${nextStatus}`);
  }

  async function deletePayment(id: string) {
    setPageError(null);
    const res = await apiClient(dbMode, `/payments/${id}`, {
      method: "DELETE",
    });
    if (!res.success) {
      setPageError(res.error?.message || "Failed to delete payment.");
      return;
    }
    await paymentsRes.refresh();
    showToast("Payment deleted");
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

  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            Revenue operations · {dbMode === "sql" ? "PostgreSQL" : "MongoDB"}
          </div>
          <h1>Payments &amp; sponsors</h1>
          <p className="subheading">
            Union / Category (U) Payer: invoices paid by either an individual
            Member or a CorporateSponsor.
          </p>
        </div>
        <button
          className="button"
          onClick={() =>
            tab === "Sponsors" ? openSponsorModal() : openPaymentModal()
          }
        >
          ＋ {tab === "Sponsors" ? "Add sponsor" : "Record payment"}
        </button>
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
          <div className="table-toolbar">
            <h2>Payment ledger</h2>
            <span className="muted">Union (U) Member &amp; CorporateSponsor payers</span>
          </div>
          <table>
            <thead>
              <tr>
                {[
                  "Payer",
                  "Union Type",
                  "Plan",
                  "Date",
                  "Method",
                  "Amount",
                  "Status",
                  "Actions",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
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
                  <td>{p.planName || p.planId}</td>
                  <td>
                    {new Date(p.paymentDate).toLocaleDateString([], {
                      month: "short",
                      day: "2-digit",
                      year: "numeric",
                    })}
                  </td>
                  <td>{p.paymentMethod}</td>
                  <td>Rs {p.amount.toLocaleString()}</td>
                  <td>
                    <select
                      className="engine-select"
                      aria-label={`Payment status for ${p.id}`}
                      value={p.status}
                      onChange={(e) =>
                        void updateStatus(
                          p,
                          e.target.value as "PAID" | "PENDING" | "REFUNDED"
                        )
                      }
                    >
                      <option value="PAID">PAID</option>
                      <option value="PENDING">PENDING</option>
                      <option value="REFUNDED">REFUNDED</option>
                    </select>
                  </td>
                  <td>
                    <button
                      className="button light"
                      onClick={() => void deletePayment(p.id)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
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
                  : "Record payment"}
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
                    <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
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
                    <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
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
                    <label htmlFor="pay-method">Payment method</label>
                    <select
                      id="pay-method"
                      value={paymentMethod}
                      onChange={(e) =>
                        setPaymentMethod(
                          e.target.value as
                            | "CASH"
                            | "CARD"
                            | "BANK_TRANSFER"
                            | "RAAST"
                        )
                      }
                    >
                      <option value="CARD">CARD</option>
                      <option value="CASH">CASH</option>
                      <option value="BANK_TRANSFER">BANK_TRANSFER</option>
                      <option value="RAAST">RAAST</option>
                    </select>
                  </div>
                  <div className="form-control">
                    <label htmlFor="pay-status">Status</label>
                    <select
                      id="pay-status"
                      value={paymentStatus}
                      onChange={(e) =>
                        setPaymentStatus(
                          e.target.value as "PAID" | "PENDING" | "REFUNDED"
                        )
                      }
                    >
                      <option value="PAID">PAID</option>
                      <option value="PENDING">PENDING</option>
                      <option value="REFUNDED">REFUNDED</option>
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
