"use client";

import { useState } from "react";
import { apiClient } from "@/lib/api-client";
import { useDbMode } from "@/context/DbModeContext";
import type { LabQueryResultDTO } from "@/types/gym";

interface QueryDescriptor {
  key: string;
  badge: string;
  title: string;
  prompt: string;
}

const SQL_CATALOG: QueryDescriptor[] = [
  {
    key: "sql_join_3_tables",
    badge: "Part-Ib · Join >= 3 Tables",
    title: "Active Members Enrolled in Workout Classes",
    prompt:
      "Retrieve all active members currently enrolled in workout classes, displaying member full name, membership plan name, workout class name, schedule day, and assigned trainer name.",
  },
  {
    key: "sql_join_group_agg",
    badge: "Part-Ib · Join + GROUP BY + Aggregation",
    title: "Revenue & Invoice Metrics per Membership Plan",
    prompt:
      "Calculate the total revenue collected, average payment amount, and number of paid invoices for each membership plan, sorted by highest total revenue.",
  },
  {
    key: "sql_subquery",
    badge: "Part-Ib · Subquery",
    title: "High-Value Active Members Above Average Payment",
    prompt:
      "Find all active members whose total paid amount is strictly greater than the average payment amount across all paid transactions.",
  },
  {
    key: "sql_set_operator",
    badge: "Part-Ib · Set Operator (INTERSECT)",
    title: "Dual-Role Staff Members (Overlapping O & Multiple Inheritance)",
    prompt:
      "List the person_id, full_name, and email of all individuals who are BOTH Gym Staff and Gym Members.",
  },
];

const MONGO_CATALOG: QueryDescriptor[] = [
  {
    key: "mongo_join_3_collections",
    badge: "Part-VI · Join >= 3 Collections ($lookup)",
    title: "Class Enrollments with Member, Class & Trainer Details",
    prompt:
      "Retrieve all class enrollments along with the enrolled member's full name, the workout class name and category, and the assigned trainer's name.",
  },
  {
    key: "mongo_multi_stage_agg",
    badge: "Part-VI · Multi-Stage Aggregation Pipeline",
    title: "Revenue Breakdown by Membership Plan & Payer Type",
    prompt:
      "Compute total collected revenue, transaction count, and average ticket size grouped by Membership Plan and Payer Type (Member vs. Corporate Sponsor) for all PAID payments, sorted by revenue descending.",
  },
];

export default function LabQueriesPage() {
  const { dbMode } = useDbMode();
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const [results, setResults] = useState<Record<string, LabQueryResultDTO>>({});
  const [running, setRunning] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const catalog = dbMode === "sql" ? SQL_CATALOG : MONGO_CATALOG;

  const stateKey = (queryKey: string) => `${dbMode}:${queryKey}`;

  async function executeQuery(queryKey: string) {
    const sk = stateKey(queryKey);
    setRunning((prev) => ({ ...prev, [sk]: true }));
    setErrors((prev) => {
      const copy = { ...prev };
      delete copy[sk];
      return copy;
    });

    const res = await apiClient<LabQueryResultDTO>(
      dbMode,
      `/queries/${queryKey}`
    );
    setRunning((prev) => ({ ...prev, [sk]: false }));

    if (res.success && res.data) {
      setResults((prev) => ({ ...prev, [sk]: res.data! }));
      setOpened((prev) => ({ ...prev, [sk]: true }));
    } else {
      setErrors((prev) => ({
        ...prev,
        [sk]: res.error?.message || "Failed to execute query.",
      }));
    }
  }

  async function executeAll() {
    await Promise.all(catalog.map((q) => executeQuery(q.key)));
  }

  function formatCell(val: unknown): string {
    if (val === null || val === undefined) return "—";
    if (typeof val === "object") return JSON.stringify(val);
    return String(val);
  }

  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            Database lab · {dbMode === "sql" ? "PostgreSQL (Part-Ib)" : "MongoDB (Part-VI)"}
          </div>
          <h1>Lab query console</h1>
          <p className="subheading">
            {dbMode === "sql"
              ? "Execute live Part-Ib SQL queries directly against PostgreSQL 16."
              : "Execute live Part-VI MQL aggregation pipelines directly against MongoDB 8."}
          </p>
        </div>
        <button className="button" onClick={() => void executeAll()}>
          ▶ Execute all ({catalog.length})
        </button>
      </div>

      <div style={{ display: "grid", gap: 14 }}>
        {catalog.map((q) => {
          const sk = stateKey(q.key);
          const res = results[sk];
          const isRunning = Boolean(running[sk]);
          const err = errors[sk];
          const showCode = Boolean(opened[sk]);

          return (
            <article className="card" key={q.key}>
              <div className="card-head">
                <div>
                  <div className="eyebrow">{q.badge}</div>
                  <h2>{res?.title || q.title}</h2>
                  <p className="subheading">{res?.englishPrompt || q.prompt}</p>
                </div>
                <button
                  className="button"
                  onClick={() => void executeQuery(q.key)}
                  disabled={isRunning}
                >
                  {isRunning ? "Running…" : "Execute live"}
                </button>
              </div>

              {err && (
                <div className="alert-error" role="alert">
                  <span>{err}</span>
                </div>
              )}

              {res && (
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10 }}>
                  <span className={`badge ${dbMode === "sql" ? "sql" : "mongo"}`}>
                    {res.rows.length} row(s)
                  </span>
                  <span className="muted">
                    Executed live in {res.executionMs} ms
                  </span>
                  <button
                    className="button light"
                    style={{ marginLeft: "auto" }}
                    onClick={() =>
                      setOpened((prev) => ({
                        ...prev,
                        [sk]: !prev[sk],
                      }))
                    }
                  >
                    {showCode ? "Hide" : "Show"} {dbMode === "sql" ? "SQL" : "MQL"}
                  </button>
                </div>
              )}

              {showCode && res && (
                <pre
                  style={{
                    overflowX: "auto",
                    background: "#14231d",
                    color: "#d9fa74",
                    padding: 16,
                    borderRadius: 10,
                    marginTop: 8,
                    marginBottom: 12,
                    fontSize: 12,
                    lineHeight: 1.6,
                  }}
                >
                  {res.rawQuery}
                </pre>
              )}

              {res && res.rows.length > 0 && (
                <div style={{ overflowX: "auto", marginTop: 8 }}>
                  <table>
                    <thead>
                      <tr>
                        {Object.keys(res.rows[0]).map((k) => (
                          <th key={k}>{k}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {res.rows.map((row, idx) => (
                        <tr key={idx}>
                          {Object.values(row).map((v, j) => (
                            <td key={j}>{formatCell(v)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {res && res.rows.length === 0 && (
                <p className="muted">Query executed successfully and returned 0 rows.</p>
              )}
            </article>
          );
        })}
      </div>
    </main>
  );
}
