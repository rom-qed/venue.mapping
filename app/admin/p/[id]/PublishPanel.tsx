"use client";

import { useState } from "react";
import type { Check } from "@/lib/checks";
import { formatDate } from "@/lib/editor-types";
import {
  archiveProposal, publishProposal, restoreProposal, unpublishProposal, type PublishResult,
} from "./publish-actions";

type Status = "draft" | "published" | "archived";
type Info = { id: string; slug: string; title: string; status: Status; has_password: boolean; expires_at: string | null };

export function ChecksList({ checks }: { checks: Check[] }) {
  if (!checks.length) return <p className="checks-ok">✓ Everything looks complete.</p>;
  const errors = checks.filter((c) => c.level === "error");
  const warnings = checks.filter((c) => c.level === "warning");
  const item = (c: Check, i: number) => (
    <li key={i} className={`check check-${c.level}`}>
      <a href={`#${c.target}`}>{c.text}</a>
    </li>
  );
  return (
    <div className="checks">
      {errors.length > 0 && (<><h3>To fix before publishing</h3><ul>{errors.map(item)}</ul></>)}
      {warnings.length > 0 && (<><h3>Worth a look</h3><ul>{warnings.map(item)}</ul></>)}
    </div>
  );
}

export function ChecksPill({ checks }: { checks: Check[] }) {
  const e = checks.filter((c) => c.level === "error").length;
  const w = checks.length - e;
  return (
    <a href="#checks" className={`checks-pill ${e ? "has-err" : w ? "has-warn" : "all-ok"}`}>
      {e ? `${e} to fix` : w ? `${w} to check` : "✓ Ready"}
      {e > 0 && w > 0 && <span> · {w} to check</span>}
    </a>
  );
}

export default function PublishPanel({
  info, checks, saved, canPublish, publishers, myName, onStatus,
}: {
  info: Info; checks: Check[]; saved: boolean; canPublish: boolean; publishers: string[]; myName: string;
  onStatus: (patch: Partial<Info>, updated_at: string) => void;
}) {
  const [dialog, setDialog] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const errors = checks.filter((c) => c.level === "error");

  const act = async (fn: () => Promise<{ ok: true; status: Status; updated_at: string } | { ok: false; error: string }>, confirmText: string) => {
    if (!confirm(confirmText)) return;
    setBusy(true); setMsg(null);
    const r = await fn().catch(() => ({ ok: false as const, error: "Connection problem." }));
    setBusy(false);
    if (r.ok) onStatus({ status: r.status }, r.updated_at); else setMsg(r.error);
  };

  const who = publishers.length ? publishers.join(" or ") : "a publisher";

  return (
    <div className="publish">
      {info.status === "archived" ? (
        <p className="hint">This page is archived: the client can no longer open it.</p>
      ) : info.status === "published" ? (
        <p className="hint">
          Live for the client{info.expires_at ? ` until ${formatDate(info.expires_at)}` : ""}. Edits are visible as soon as they are saved.
        </p>
      ) : (
        <p className="hint">Draft: only QED can see it, through “Preview”.</p>
      )}

      {canPublish ? (
        <div className="publish-actions">
          {info.status === "draft" && (
            <button type="button" className="btn-primary" disabled={busy} onClick={() => setDialog(true)}>Publish…</button>
          )}
          {info.status === "published" && (
            <>
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => setDialog(true)}>Password &amp; end date…</button>
              <button type="button" className="btn-secondary" disabled={busy}
                onClick={() => act(() => unpublishProposal(info.id), "Take this page offline? The client won't be able to open it until it is published again.")}>
                Take offline
              </button>
            </>
          )}
          {info.status !== "archived" && (
            <button type="button" className="btn-quiet" disabled={busy}
              onClick={() => act(() => archiveProposal(info.id), "Archive this page? The client won't be able to open it any more. You can restore it later.")}>
              Archive
            </button>
          )}
          {info.status === "archived" && (
            <button type="button" className="btn-secondary" disabled={busy}
              onClick={() => act(() => restoreProposal(info.id), "Restore this page as a draft?")}>Restore as draft</button>
          )}
        </div>
      ) : (
        info.status === "draft" && (
          <p className="hint">When everything is ready, ask {who} to publish it. {errors.length > 0 && "Fix the red points first."}</p>
        )
      )}
      {msg && <p className="field-error" role="alert">{msg}</p>}

      {dialog && (
        <PublishDialog info={info} checks={checks} saved={saved} myName={myName}
          onClose={() => setDialog(false)}
          onDone={(r) => onStatus({ status: "published", has_password: true, expires_at: r.expires_at }, r.updated_at)} />
      )}
    </div>
  );
}

function PublishDialog({
  info, checks, saved, myName, onClose, onDone,
}: {
  info: Info; checks: Check[]; saved: boolean; myName: string;
  onClose: () => void; onDone: (r: Extract<PublishResult, { ok: true }>) => void;
}) {
  const [live] = useState(info.status === "published"); // as it was when the dialog opened
  const errors = checks.filter((c) => c.level === "error");
  const warnings = checks.filter((c) => c.level === "warning");
  const [expires, setExpires] = useState(info.expires_at ?? "");
  const [keep, setKeep] = useState(live && info.has_password);
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ text: string; checks?: Check[] } | null>(null);
  const [done, setDone] = useState<{ password: string | null } | null>(null);

  const url = typeof window !== "undefined" ? `${location.origin}/p/${info.slug}` : `/p/${info.slug}`;
  const canGo = saved && !errors.length && (live || !warnings.length || ack) && !busy;

  const go = async () => {
    setBusy(true); setErr(null);
    const r = await publishProposal(info.id, { keepPassword: keep, expiresAt: expires || null })
      .catch(() => ({ ok: false as const, error: "Connection problem. Please try again." }));
    setBusy(false);
    if (!r.ok) { setErr({ text: r.error, checks: "checks" in r ? r.checks : undefined }); return; }
    onDone(r);
    setDone({ password: r.password });
  };

  const first = myName.split(" ")[0];
  const linkMsg = `Hello,\n\nAs promised, here is our venue proposal for ${info.title}:\n${url}\n\nThe page is protected by a password, which I'm sending you in a separate message.\n\nBest,\n${first}`;
  const pwMsg = done?.password ? `Password for the venue proposal: ${done.password}` : "";

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="pub-title" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal-card card publish-modal">
        {!done ? (
          <>
            <h2 id="pub-title">{live ? "Password & end date" : "Publish this page"}</h2>
            {!saved && <p className="note">Saving your last changes… one moment.</p>}
            {errors.length > 0 && (<><p className="field-error">Fix these points first:</p><ChecksList checks={errors} /></>)}
            {!live && !errors.length && warnings.length > 0 && (
              <label className="ack">
                <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                <span>I checked the {warnings.length} point{warnings.length > 1 ? "s" : ""} “worth a look” and the page can go out as it is.</span>
              </label>
            )}
            <label className="field">
              <span>Page online until (optional)</span>
              <input type="date" value={expires} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setExpires(e.target.value)} />
              <small className="hint">After this date the link stops working. Leave empty to keep it online until it is archived.</small>
            </label>
            {info.has_password && (
              <label className="ack">
                <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
                <span>Keep the current password (the client already has it). Untick to create a new one: the old one stops working.</span>
              </label>
            )}
            {err && (<><p className="field-error" role="alert">{err.text}</p>{err.checks && <ChecksList checks={err.checks} />}</>)}
            <div className="modal-actions">
              <button type="button" className="btn-quiet" onClick={onClose} disabled={busy}>Cancel</button>
              <button type="button" className="btn-primary" onClick={go} disabled={!canGo}>
                {busy ? "Publishing…" : live ? "Save" : "Publish"}
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 id="pub-title">{live ? "Saved" : "The page is live"}</h2>
            <Copy label="Link" value={url} />
            {done.password ? (
              <>
                <Copy label="Password" value={done.password} />
                <p className="note">Copy the password now: it is shown only once. If it gets lost, create a new one here.</p>
              </>
            ) : (
              <p className="hint">The password is unchanged.</p>
            )}
            {done.password && (
              <details className="msg-drafts">
                <summary>Suggested messages to the client (link and password sent separately)</summary>
                <Copy label="Message 1: link" value={linkMsg} multiline />
                <Copy label="Message 2: password" value={pwMsg} multiline />
              </details>
            )}
            <div className="modal-actions">
              <a className="btn-secondary" href={url} target="_blank" rel="noopener">Open the client page</a>
              <button type="button" className="btn-primary" onClick={onClose}>Done</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Copy({ label, value, multiline }: { label: string; value: string; multiline?: boolean }) {
  const [ok, setOk] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setOk(true); setTimeout(() => setOk(false), 1500); } catch { /* select manually */ }
  };
  return (
    <div className="copy">
      <span className="copy-label">{label}</span>
      <div className="copy-row">
        {multiline ? <textarea readOnly value={value} rows={Math.min(12, value.split("\n").length + 2)} /> : <input readOnly value={value} onFocus={(e) => e.target.select()} />}
        <button type="button" className="btn-secondary" onClick={copy}>{ok ? "Copied ✓" : "Copy"}</button>
      </div>
    </div>
  );
}
