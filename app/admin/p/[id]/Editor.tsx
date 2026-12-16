"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DragHandle, SortableList } from "@/components/admin/Sortable";
import { Lines, Rows } from "@/components/admin/Rows";
import {
  AUTO_ROWS, CURRENCIES, OPTION_KINDS, optionShort, optionText, parseAmount,
  type EditorProposal, type EditorVenue, type OptionKind,
} from "@/lib/editor-types";
import { formatAmount } from "@/lib/format";
import PhotoManager from "@/components/admin/PhotoManager";
import { runChecks } from "@/lib/checks";
import PublishPanel, { ChecksList, ChecksPill } from "./PublishPanel";
import { createVenue, geocode, saveProposal, searchVenues, type LibraryVenue } from "./actions";

type SaveState =
  | { kind: "saved"; at: Date | null }
  | { kind: "dirty" }
  | { kind: "saving" }
  | { kind: "error"; message: string }
  | { kind: "conflict"; by: string | null };

const STATUS_LABEL = { draft: "Draft", published: "Published", archived: "Archived" };

const BRIEF_PRESETS = ["Date", "Guests", "Format", "Catering", "AV", "Accommodation"].map((l) => ({ label: l, row: { label: l } }));
const PRICING_PRESETS = ["Venue", "Meeting room", "Catering", "Welcome drinks", "Dinner", "Drinks", "AV", "Wi-Fi", "Also included"]
  .map((l) => ({ label: l, row: { label: l } }));
const COMPARISON_PRESETS = ["Setting", "Travel time", "Capacity", "Dinner space", "Catering", "Drinks", "AV", "Option status"]
  .map((l) => ({ label: l, row: { label: l } }));
const REASONS = ["Not available", "Not suitable", "No reply", "Too expensive", "Too small", "Too far"];

function useDebounced(fn: () => void, ms: number, deps: unknown[]) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(fn, ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export default function Editor({ initial, me, canPublish, publishers }: {
  initial: EditorProposal; me: { name: string; email: string }; canPublish: boolean; publishers: string[];
}) {
  const [p, setP] = useState(initial);
  const [photoCounts, setPhotoCounts] = useState<Record<string, number>>({});
  const setPhotoCount = useCallback((venueId: string, n: number) =>
    setPhotoCounts((c) => (c[venueId] === n ? c : { ...c, [venueId]: n })), []);
  const checks = useMemo(() => runChecks(p, photoCounts), [p, photoCounts]);
  const [save, setSave] = useState<SaveState>({ kind: "saved", at: null });
  const base = useRef(initial.updated_at);
  const inFlight = useRef(false);
  const latest = useRef(p);
  latest.current = p;

  const update = useCallback((patch: Partial<EditorProposal>) => {
    setP((cur) => ({ ...cur, ...patch }));
    setSave((s) => (s.kind === "conflict" ? s : { kind: "dirty" }));
  }, []);
  const updateVenue = useCallback((pvId: string, patch: Partial<EditorVenue>) => {
    setP((cur) => ({ ...cur, venues: cur.venues.map((v) => (v.pvId === pvId ? { ...v, ...patch } : v)) }));
    setSave((s) => (s.kind === "conflict" ? s : { kind: "dirty" }));
  }, []);

  const doSave = useCallback(async () => {
    if (inFlight.current) { setTimeout(doSave, 400); return; }
    inFlight.current = true;
    setSave({ kind: "saving" });
    const snapshot = latest.current;
    let again = false;
    try {
      const r = await saveProposal(snapshot, base.current);
      if (r.ok) {
        base.current = r.updated_at;
        if (latest.current === snapshot) setSave({ kind: "saved", at: new Date() });
        else { setSave({ kind: "dirty" }); again = true; } // edits came in while saving
      } else if (r.conflict) {
        setSave({ kind: "conflict", by: r.conflict.by });
      } else {
        setSave({ kind: "error", message: r.error });
      }
    } catch {
      setSave({ kind: "error", message: "Connection problem. Your changes are kept here; retrying soon." });
    } finally {
      inFlight.current = false;
      if (again) setTimeout(() => doSaveRef.current(), 300);
    }
  }, []);
  const doSaveRef = useRef(doSave);
  doSaveRef.current = doSave;

  useDebounced(() => { if (save.kind === "dirty") doSave(); }, 1200, [p]);
  useEffect(() => {
    if (save.kind !== "error") return;
    const t = setTimeout(doSave, 8000);
    return () => clearTimeout(t);
  }, [save, doSave]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (save.kind === "dirty" || save.kind === "saving" || save.kind === "error") e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [save]);

  const addVenue = (v: LibraryVenue) => {
    if (p.venues.some((x) => x.venueId === v.id)) return;
    const nv: EditorVenue = {
      pvId: crypto.randomUUID(), venueId: v.id, usage: v.used, name: v.name, tagline: v.tagline ?? "",
      address: v.address ?? "", website: v.website ?? "", latitude: v.latitude, longitude: v.longitude,
      option_kind: null, option_date: "", option_text: "", travel_text: "", description: v.description ?? "",
      pros: [], cons: [], pricing_rows: [], total: "", currency: "EUR", total_label: "Total (excl. VAT)",
      extra_rows: [], footnotes: [], comparison: {}, hidden_photos: [],
    };
    update({ venues: [...p.venues, nv] });
    setTimeout(() => document.getElementById(`v-${nv.pvId}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const comparisonLabels = p.comparison_rows.map((r) => r.label.trim()).filter(Boolean);

  return (
    <div className="editor">
      <div className="editor-top">
        <div className="editor-top-inner">
          <Link href="/admin" className="back">← All pages</Link>
          <div className="editor-title">
            <span className="prow-client">{p.client_name || "Client"}</span>
            <strong>{p.title || "Untitled"}</strong>
          </div>
          <span className={`status status-${p.status}`}>{STATUS_LABEL[p.status]}</span>
          <ChecksPill checks={checks} />
          <SaveBadge state={save} onRetry={doSave} />
          <a className="btn-secondary btn-small" href={`/preview/${p.id}`} target="_blank" rel="noopener">Preview</a>
        </div>
      </div>

      {save.kind === "conflict" && (
        <div className="banner banner-warn" role="alert">
          {save.by ? `${save.by.split("@")[0]} ` : "Someone "} saved this page after you opened it. To avoid overwriting their work,
          your last changes were not saved. <button type="button" className="admin-link" onClick={() => location.reload()}>Reload the page</button>
        </div>
      )}
      {p.status === "published" && (
        <div className="banner banner-live">This page is live: changes are visible to the client as soon as they are saved.</div>
      )}
      {p.status === "archived" && (
        <div className="banner banner-warn">This page is archived: the client can no longer open it. Restore it at the bottom of the page.</div>
      )}

      <div className="editor-body">
        <nav className="editor-nav" aria-label="Sections">
          <a href="#event">Event</a>
          <a href="#brief">Brief &amp; programme</a>
          <a href="#venues">Venues <span className="tab-count">{p.venues.length}</span></a>
          {p.venues.map((v, i) => (
            <a key={v.pvId} href={`#v-${v.pvId}`} className="editor-nav-sub">{i + 1}. {v.name || "Untitled venue"}</a>
          ))}
          <a href="#comparison">Comparison</a>
          <a href="#others">Other venues</a>
          <a href="#next">Next steps</a>
          <a href="#checks" className="editor-nav-checks">Checks &amp; publish</a>
        </nav>

        <div className="editor-main">
          {/* EVENT */}
          <section id="event" className="ecard">
            <h2>Event</h2>
            <div className="grid2">
              <Field label="Client" value={p.client_name} onChange={(v) => update({ client_name: v })} required />
              <Field label="Event title" value={p.title} onChange={(v) => update({ title: v })} required />
              <Field label="Date(s)" value={p.dates_text} onChange={(v) => update({ dates_text: v })} placeholder="Monday 18 October 2027" />
              <Field label="Number of guests" value={p.guests_text} onChange={(v) => update({ guests_text: v })} placeholder="Approx. 120 guests" />
              <Field label="Format" value={p.format_text} onChange={(v) => update({ format_text: v })} placeholder="Welcome reception and seated dinner" />
              <Field label="City" value={p.city} onChange={(v) => update({ city: v })} placeholder="Brussels" />
              <Field label="Reference point for travel times" value={p.reference_point} onChange={(v) => update({ reference_point: v })}
                placeholder="The Ritz-Carlton, the airport…" hint="Travel times for each venue are given from here." />
              <Field label="Subtitle" value={p.subtitle} onChange={(v) => update({ subtitle: v })} placeholder="Venue mapping" />
            </div>
            <Field label="Introduction (optional)" value={p.intro} onChange={(v) => update({ intro: v })} multiline
              placeholder="2–3 sentences on how the venues were selected." />
            <div className="grid2">
              <Field label="QED contact name (optional)" value={p.contact_name} onChange={(v) => update({ contact_name: v })} />
              <Field label="QED contact email (optional)" value={p.contact_email} onChange={(v) => update({ contact_email: v })} type="email" />
            </div>
            {!p.contact_name && (
              <button type="button" className="chip" onClick={() => update({ contact_name: me.name, contact_email: me.email })}>
                Use me as the contact
              </button>
            )}
            <Field label="VAT note" value={p.vat_note} onChange={(v) => update({ vat_note: v })} placeholder="All prices excluding VAT" />
          </section>

          {/* BRIEF */}
          <section id="brief" className="ecard">
            <h2>Brief &amp; programme</h2>
            <h3>Brief shared with the venues</h3>
            <Rows rows={p.brief} onChange={(brief) => update({ brief })} blank={{ label: "", value: "" }}
              cols={[{ field: "label", placeholder: "Label", width: "0 0 160px" }, { field: "value", placeholder: "What was asked", multiline: true }]}
              presets={BRIEF_PRESETS} addLabel="+ Other" empty="Add what you asked every venue for." />
            <h3>Programme (optional)</h3>
            <Rows rows={p.programme} onChange={(programme) => update({ programme })} blank={{ time: "", label: "" }}
              cols={[{ field: "time", placeholder: "19:30", width: "0 0 130px" }, { field: "label", placeholder: "Welcome drinks" }]}
              addLabel="+ Add programme item" />
          </section>

          {/* VENUES */}
          <section id="venues" className="ecard">
            <h2>Venues</h2>
            <VenuePicker onPick={addVenue} taken={p.venues.map((v) => v.venueId)} />
            {p.venues.length > 1 && (
              <>
                <h3>Order on the page</h3>
                <p className="hint">Drag to reorder. Option numbers follow this order.</p>
                <SortableList items={p.venues} getId={(v) => v.pvId} onReorder={(venues) => update({ venues })} className="order-list">
                  {(v, i, handle) => (
                    <div className="order-item">
                      <DragHandle handle={handle} />
                      <span className="order-num">Option {i + 1}</span>
                      <span>{v.name || "Untitled venue"}</span>
                    </div>
                  )}
                </SortableList>
              </>
            )}
          </section>

          {p.venues.map((v, i) => (
            <VenueCard
              key={v.pvId}
              v={v}
              index={i}
              reference={p.reference_point}
              onChange={(patch) => updateVenue(v.pvId, patch)}
              onPhotoCount={setPhotoCount}
              onRemove={() => {
                if (confirm(`Remove ${v.name || "this venue"} from this page? The venue stays in the library.`))
                  update({ venues: p.venues.filter((x) => x.pvId !== v.pvId) });
              }}
            />
          ))}

          {/* COMPARISON */}
          <section id="comparison" className="ecard">
            <h2>Comparison</h2>
            <p className="hint">Rows of the side-by-side table. &quot;Option status&quot; and the total are filled in automatically.</p>
            <Rows rows={p.comparison_rows} onChange={(comparison_rows) => update({ comparison_rows })} blank={{ label: "" }}
              cols={[{ field: "label", placeholder: "Criterion" }]} presets={COMPARISON_PRESETS.filter((x) => !comparisonLabels.includes(x.label))}
              addLabel="+ Other criterion" />
            {comparisonLabels.length > 0 && p.venues.length > 0 && (
              <div className="table-scroll cmp-wrap">
                <table className="cmp">
                  <thead>
                    <tr>
                      <th />
                      {p.venues.map((v, i) => <th key={v.pvId}><span className="compare-option">Option {i + 1}</span>{v.name}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {comparisonLabels.map((label) => (
                      <tr key={label}>
                        <th scope="row">{label}</th>
                        {p.venues.map((v) => (
                          <td key={v.pvId}>
                            {AUTO_ROWS.includes(label) ? (
                              <span className="auto">{optionShort(v.option_kind, v.option_date || null, v.option_text || null)}</span>
                            ) : (
                              <textarea rows={2} value={v.comparison[label] ?? ""} placeholder="–"
                                onChange={(e) => updateVenue(v.pvId, { comparison: { ...v.comparison, [label]: e.target.value } })} />
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                    <tr>
                      <th scope="row">Total (excl. VAT)</th>
                      {p.venues.map((v) => <td key={v.pvId}><span className="auto">{totalLabel(v)}</span></td>)}
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* OTHERS */}
          <section id="others" className="ecard">
            <h2>Other venues considered</h2>
            <datalist id="reasons">{REASONS.map((r) => <option key={r} value={r} />)}</datalist>
            <Rows rows={p.other_venues} onChange={(other_venues) => update({ other_venues })} blank={{ name: "", reason: "" }}
              cols={[{ field: "name", placeholder: "Venue name" }, { field: "reason", placeholder: "Reason", list: "reasons", width: "0 0 220px" }]}
              addLabel="+ Add venue" empty="Venues you contacted but are not proposing, with the reason." />
          </section>

          {/* NEXT STEPS */}
          <section id="next" className="ecard">
            <h2>Next steps</h2>
            <Rows rows={p.next_steps} onChange={(next_steps) => update({ next_steps })} blank={{ title: "", text: "" }}
              cols={[{ field: "title", placeholder: "Step", width: "0 0 240px" }, { field: "text", placeholder: "What happens", multiline: true }]}
              addLabel="+ Add step" />
          </section>

          {/* CHECKS & PUBLISH */}
          <section id="checks" className="ecard">
            <h2>Checks &amp; publish</h2>
            <ChecksList checks={checks} />
            <PublishPanel
              info={{ id: p.id, slug: p.slug, title: p.title, status: p.status, has_password: p.has_password, expires_at: p.expires_at }}
              checks={checks} saved={save.kind === "saved"} canPublish={canPublish} publishers={publishers} myName={me.name}
              onStatus={(patch, updated_at) => { base.current = updated_at; setP((cur) => ({ ...cur, ...patch })); }}
            />
          </section>
        </div>
      </div>
    </div>
  );
}

function totalLabel(v: EditorVenue): string {
  const n = parseAmount(v.total);
  if (n === null) return "To be confirmed";
  if (Number.isNaN(n)) return "⚠ not a number";
  return formatAmount(n, v.currency || "EUR") ?? "To be confirmed";
}

function SaveBadge({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  if (state.kind === "saving") return <span className="save save-busy">Saving…</span>;
  if (state.kind === "dirty") return <span className="save save-busy">Unsaved changes</span>;
  if (state.kind === "error")
    return <button type="button" className="save save-error" onClick={onRetry} title={state.message}>Not saved – retry</button>;
  if (state.kind === "conflict") return <span className="save save-error">Not saved</span>;
  return (
    <span className="save save-ok">
      ✓ {state.at ? `Saved ${state.at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : "All changes saved"}
    </span>
  );
}

function Field({
  label, value, onChange, placeholder, multiline, hint, type = "text", required,
}: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string;
  multiline?: boolean; hint?: string; type?: string; required?: boolean;
}) {
  return (
    <label className="field">
      <span>{label}{required && <em className="req"> *</em>}</span>
      {multiline ? (
        <textarea rows={3} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
      {hint && <small className="hint">{hint}</small>}
    </label>
  );
}

function VenuePicker({ onPick, taken }: { onPick: (v: LibraryVenue) => void; taken: string[] }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<LibraryVenue[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    const t = setTimeout(async () => {
      const r = await searchVenues(q);
      if (live) setResults(r);
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [q, open]);

  const create = async () => {
    setBusy(true); setError(null);
    const r = await createVenue(q);
    setBusy(false);
    if ("error" in r) { setError(r.error); return; }
    onPick(r); setQ(""); setOpen(false);
  };

  const exact = results.some((r) => r.name.toLowerCase() === q.trim().toLowerCase());

  return (
    <div className="picker">
      <label className="field">
        <span>Add a venue</span>
        <input
          value={q}
          placeholder="Search the venue library, or type a new venue's name"
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 200)}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
        />
      </label>
      {open && (
        <ul className="picker-list" role="listbox">
          {results.map((r) => {
            const already = taken.includes(r.id);
            return (
              <li key={r.id}>
                <button type="button" disabled={already} onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { onPick(r); setQ(""); setOpen(false); }}>
                  <strong>{r.name}</strong>
                  <span>{[r.city, r.tagline].filter(Boolean).join(" · ") || "No details yet"}</span>
                  <span className="picker-meta">
                    {already ? "Already on this page" : `${r.photos} photo${r.photos === 1 ? "" : "s"} · used in ${r.used} page${r.used === 1 ? "" : "s"}`}
                  </span>
                </button>
              </li>
            );
          })}
          {q.trim() && !exact && (
            <li>
              <button type="button" className="picker-new" disabled={busy} onMouseDown={(e) => e.preventDefault()} onClick={create}>
                {busy ? "Creating…" : <>+ Create <strong>&ldquo;{q.trim()}&rdquo;</strong> as a new venue</>}
              </button>
            </li>
          )}
          {!q.trim() && results.length === 0 && <li className="picker-empty">The venue library is empty. Type a name to create a venue.</li>}
        </ul>
      )}
      {error && <p className="lock-error">{error}</p>}
    </div>
  );
}

function VenueCard({
  v, index, reference, onChange, onRemove, onPhotoCount,
}: {
  v: EditorVenue; index: number; reference: string;
  onChange: (patch: Partial<EditorVenue>) => void; onRemove: () => void;
  onPhotoCount: (venueId: string, visible: number) => void;
}) {
  // A library change (upload, reorder) only needs a page re-save when this page hides some photos.
  const hiddenRef = useRef(v.hidden_photos);
  hiddenRef.current = v.hidden_photos;
  const onTouch = useCallback(() => {
    if (hiddenRef.current.length) onChange({ hidden_photos: [...hiddenRef.current] });
  }, [onChange]);
  const [open, setOpen] = useState(true);
  const [geo, setGeo] = useState<{ busy: boolean; msg: string | null }>({ busy: false, msg: null });
  const kindInfo = OPTION_KINDS.find((o) => o.kind === v.option_kind);
  const preview = optionText(v.option_kind, v.option_date || null, v.option_text || null);
  const amount = parseAmount(v.total);

  const findOnMap = async () => {
    setGeo({ busy: true, msg: null });
    const r = await geocode([v.name, v.address].filter(Boolean).join(", "));
    const r2 = "error" in r && v.address ? await geocode(v.address) : r;
    if ("error" in r2) { setGeo({ busy: false, msg: r2.error }); return; }
    onChange({ latitude: r2.lat, longitude: r2.lng });
    setGeo({ busy: false, msg: `Found: ${r2.label}` });
  };

  return (
    <section id={`v-${v.pvId}`} className="ecard vcard">
      <header className="vcard-head">
        <button type="button" className="vcard-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
          <span className="order-num">Option {index + 1}</span>
          <h2>{v.name || "Untitled venue"}</h2>
          <span className="vcard-chev">{open ? "▾" : "▸"}</span>
        </button>
        <span className="vcard-summary">{preview ?? "No option status"} · {totalLabel(v)}</span>
        <button type="button" className="icon-btn" onClick={onRemove} aria-label="Remove venue from this page" title="Remove from this page">×</button>
      </header>

      {open && (
        <div className="vcard-body">
          <fieldset className="group">
            <legend>Venue details</legend>
            {v.usage > 0 && (
              <p className="note">Shared venue: name, tagline, address and website also change on the {v.usage} other page{v.usage === 1 ? "" : "s"} using it.</p>
            )}
            <div className="grid2">
              <Field label="Name" value={v.name} onChange={(name) => onChange({ name })} required />
              <Field label="One-line description" value={v.tagline} onChange={(tagline) => onChange({ tagline })} placeholder="Palace hotel on the Bosphorus" />
            </div>
            <div className="addr">
              <Field label="Full address" value={v.address} onChange={(address) => onChange({ address, latitude: null, longitude: null })}
                placeholder="Street and number, postcode, city" />
              <button type="button" className="btn-secondary" onClick={findOnMap} disabled={geo.busy || (!v.address && !v.name)}>
                {geo.busy ? "Searching…" : v.latitude !== null ? "Find again" : "Find on map"}
              </button>
            </div>
            {geo.msg && <p className="hint">{geo.msg}</p>}
            {v.latitude !== null && v.longitude !== null ? (
              <iframe className="mini-map" title={`Map of ${v.name}`} loading="lazy"
                src={`https://www.openstreetmap.org/export/embed.html?bbox=${v.longitude - 0.006},${v.latitude - 0.004},${v.longitude + 0.006},${v.latitude + 0.004}&layer=mapnik&marker=${v.latitude},${v.longitude}`} />
            ) : (
              <p className="hint">No map yet: click &quot;Find on map&quot; so the client sees where the venue is.</p>
            )}
            <Field label="Website (optional)" value={v.website} onChange={(website) => onChange({ website })} placeholder="https://" />
          </fieldset>

          <fieldset className="group">
            <legend>Availability</legend>
            <div className="grid2">
              <label className="field">
                <span>Option status</span>
                <select value={v.option_kind ?? ""} onChange={(e) => onChange({ option_kind: (e.target.value || null) as OptionKind | null })}>
                  <option value="">Choose…</option>
                  {OPTION_KINDS.map((o) => <option key={o.kind} value={o.kind}>{o.label}</option>)}
                </select>
              </label>
              {kindInfo?.needs === "date" && (
                <Field label="Until" type="date" value={v.option_date} onChange={(option_date) => onChange({ option_date })} />
              )}
              {kindInfo?.needs === "text" && (
                <Field label={v.option_kind === "available_on" ? "Dates" : "Wording"} value={v.option_text}
                  onChange={(option_text) => onChange({ option_text })} />
              )}
            </div>
            {preview && <p className="hint">Shown to the client as: <strong>{preview}</strong></p>}
            <Field label="Travel time" value={v.travel_text} onChange={(travel_text) => onChange({ travel_text })}
              placeholder={reference ? `Approx. 10 minutes from ${reference}` : "Approx. 10 minutes from the hotel"} />
          </fieldset>

          <fieldset className="group">
            <legend>Presentation</legend>
            <Field label="Description (optional)" value={v.description} onChange={(description) => onChange({ description })} multiline
              placeholder="What the venue is and why it fits this event." />
            <div className="grid2">
              <div>
                <h3>Pros</h3>
                <Lines items={v.pros} onChange={(pros) => onChange({ pros })} placeholder="e.g. 5 minutes from the hotel" addLabel="+ Add a pro" />
              </div>
              <div>
                <h3>Cons</h3>
                <Lines items={v.cons} onChange={(cons) => onChange({ cons })} placeholder="e.g. terrace shared with other guests" addLabel="+ Add a con" />
              </div>
            </div>
            <PhotoManager venueId={v.venueId} venueName={v.name || "this venue"} hidden={v.hidden_photos} sharedWith={v.usage}
              onHiddenChange={(hidden_photos) => onChange({ hidden_photos })}
              onLibraryChange={onTouch} onCount={(n) => onPhotoCount(v.venueId, n)} />
          </fieldset>

          <fieldset className="group">
            <legend>What&apos;s included &amp; price</legend>
            <Rows rows={v.pricing_rows} onChange={(pricing_rows) => onChange({ pricing_rows })} blank={{ label: "", content: "" }}
              cols={[{ field: "label", placeholder: "Item", width: "0 0 170px" }, { field: "content", placeholder: "What's included", multiline: true }]}
              presets={PRICING_PRESETS.filter((x) => !v.pricing_rows.some((r) => r.label === x.label))} addLabel="+ Other"
              empty="One row per item: venue, catering, drinks, AV…" />
            <div className="total-row">
              <Field label="Total excl. VAT" value={v.total} onChange={(total) => onChange({ total })} placeholder="Leave empty = to be confirmed" />
              <label className="field">
                <span>Currency</span>
                <select value={v.currency} onChange={(e) => onChange({ currency: e.target.value })}>
                  {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              <div className={`total-preview ${Number.isNaN(amount) ? "bad" : ""}`}>{totalLabel(v)}</div>
            </div>
            <h3>Extra rows under the total (optional)</h3>
            <Rows rows={v.extra_rows} onChange={(extra_rows) => onChange({ extra_rows })} blank={{ label: "", content: "" }}
              cols={[{ field: "label", placeholder: "Item", width: "0 0 170px" }, { field: "content", placeholder: "Details", multiline: true }]}
              presets={[{ label: "Bedrooms", row: { label: "Bedrooms", content: "Single occupancy – \nDouble occupancy – " } }]} addLabel="+ Other" />
            <h3>Footnotes</h3>
            <Lines items={v.footnotes} onChange={(footnotes) => onChange({ footnotes })} placeholder="Footnote" addLabel="+ Other footnote"
              presets={[
                { label: "Price basis", text: `Prices are based on ${new Date().getFullYear()} prices and are subject to change in ${new Date().getFullYear() + 1}.` },
                { label: "Exchange rate", text: "Prices were quoted in [currency] and are subject to change depending on the exchange rate." },
                { label: "Not included", text: "Not included: " },
                { label: "Menu", text: "Menu to be selected." },
              ]} />
          </fieldset>
        </div>
      )}
    </section>
  );
}

