"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { createProposal, type CreateState } from "./actions";

export type Row = {
  id: string;
  slug: string;
  title: string;
  client: string;
  status: "draft" | "published" | "archived";
  dates: string | null;
  city: string | null;
  updatedAt: string;
  updatedBy: string | null;
  venues: number;
};

const FILTERS = [
  { key: "active", label: "Active" },
  { key: "draft", label: "Drafts" },
  { key: "published", label: "Published" },
  { key: "archived", label: "Archived" },
  { key: "all", label: "All" },
] as const;
type FilterKey = (typeof FILTERS)[number]["key"];

const STATUS_LABEL = { draft: "Draft", published: "Published", archived: "Archived" };

function ago(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export default function Dashboard({ rows, firstName }: { rows: Row[]; firstName: string }) {
  const [filter, setFilter] = useState<FilterKey>("active");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [state, action, pending] = useActionState<CreateState, FormData>(createProposal, { error: null });

  const counts = useMemo(() => {
    const c: Record<FilterKey, number> = { active: 0, draft: 0, published: 0, archived: 0, all: rows.length };
    for (const r of rows) {
      c[r.status]++;
      if (r.status !== "archived") c.active++;
    }
    return c;
  }, [rows]);

  const shown = rows.filter((r) => {
    const okStatus =
      filter === "all" ? true : filter === "active" ? r.status !== "archived" : r.status === filter;
    const needle = q.trim().toLowerCase();
    const okText =
      !needle || [r.title, r.client, r.city ?? ""].some((t) => t.toLowerCase().includes(needle));
    return okStatus && okText;
  });

  return (
    <div className="admin-container">
      <div className="admin-head">
        <div>
          <h1>Hello {firstName}</h1>
          <p className="admin-sub">Venue mapping pages for our clients.</p>
        </div>
        <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
          + New venue mapping
        </button>
      </div>

      {creating && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="new-title" onClick={() => setCreating(false)}>
          <form action={action} className="modal-card card" onClick={(e) => e.stopPropagation()}>
            <h2 id="new-title">New venue mapping</h2>
            <label className="field">
              <span>Client</span>
              <input name="client_name" required autoFocus placeholder="e.g. ACCIS" />
            </label>
            <label className="field">
              <span>Event title</span>
              <input name="title" required placeholder="e.g. ACCIS – WCCRC 2027 Gala dinner" />
            </label>
            {state.error && <p className="lock-error" role="alert">{state.error}</p>}
            <div className="modal-actions">
              <button type="button" className="btn-secondary" onClick={() => setCreating(false)}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={pending}>
                {pending ? "Creating…" : "Create draft"}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="admin-toolbar">
        <div className="tabs" role="tablist">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              role="tab"
              aria-selected={filter === f.key}
              className={filter === f.key ? "tab active" : "tab"}
              onClick={() => setFilter(f.key)}
            >
              {f.label} <span className="tab-count">{counts[f.key]}</span>
            </button>
          ))}
        </div>
        <input
          type="search"
          className="search"
          placeholder="Search client, event or city"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search pages"
        />
      </div>

      {shown.length === 0 ? (
        <div className="empty card">
          {rows.length === 0 ? (
            <>
              <h2>No venue mappings yet</h2>
              <p>Create the first one with the button above.</p>
            </>
          ) : (
            <p>No page matches this filter.</p>
          )}
        </div>
      ) : (
        <ul className="plist">
          {shown.map((r) => (
            <li key={r.id}>
              <Link href={`/admin/p/${r.id}`} className="prow card">
                <div className="prow-main">
                  <span className="prow-client">{r.client}</span>
                  <span className="prow-title">{r.title}</span>
                  <span className="prow-meta">
                    {[r.dates, r.city, `${r.venues} venue${r.venues === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
                  </span>
                </div>
                <div className="prow-side">
                  <span className={`status status-${r.status}`}>{STATUS_LABEL[r.status]}</span>
                  <span className="prow-updated">
                    Updated {ago(r.updatedAt)}
                    {r.updatedBy ? ` by ${r.updatedBy.split("@")[0]}` : ""}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
