"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DragHandle, SortableList } from "@/components/admin/Sortable";
import type { EditorPhoto } from "@/lib/photos";
import { deletePhoto, getPhotos, reorderPhotos, setCaption, setCover } from "@/app/admin/p/[id]/photo-actions";

const MAX_SIDE = 2400;
const MAX_BYTES = 3.8 * 1024 * 1024;
const PARALLEL = 2;

type Upload = { id: string; name: string; progress: number; error?: string; preview: string };

/** Resize in the browser: max 2400 px, JPEG, EXIF (incl. GPS) stripped. */
async function prepare(file: File): Promise<Blob> {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(/hei[cf]/i.test(file.type + file.name)
      ? "iPhone HEIC photos can't be read here. Export them as JPEG first."
      : "This file can't be read as a photo.");
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); // PNG transparency → white
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  for (const q of [0.85, 0.75, 0.6]) {
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", q));
    if (blob && blob.size <= MAX_BYTES) return blob;
  }
  throw new Error("This photo is too large, even after resizing.");
}

function send(venueId: string, blob: Blob, caption: string, onProgress: (p: number) => void): Promise<EditorPhoto> {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append("venueId", venueId);
    fd.append("caption", caption);
    fd.append("file", blob, "photo.jpg");
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/admin/api/photos");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let body: { photo?: EditorPhoto; error?: string } = {};
      try { body = JSON.parse(xhr.responseText); } catch { /* not JSON, e.g. a login redirect */ }
      if (xhr.status === 200 && body.photo) resolve(body.photo);
      else reject(new Error(body.error ?? (xhr.status === 413 ? "This photo is too large." : "Upload failed. Are you still signed in?")));
    };
    xhr.onerror = () => reject(new Error("Connection problem during upload."));
    xhr.send(fd);
  });
}

/** "Ballroom-dinner_setup.jpg" → "Ballroom dinner setup" (only if the name looks meaningful). */
function captionFromName(name: string) {
  const base = name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
  if (!base || /^(img|dsc|dscn|pxl|photo|image|screenshot|whatsapp|unnamed)\b/i.test(base) || /^\d+[\d\s]*$/.test(base)) return "";
  return base.charAt(0).toUpperCase() + base.slice(1);
}

export default function PhotoManager({
  venueId, venueName, hidden, onHiddenChange, onLibraryChange, sharedWith, onCount,
}: {
  onCount?: (visible: number) => void;
  venueId: string;
  venueName: string;
  hidden: string[];
  onHiddenChange: (hidden: string[]) => void;
  onLibraryChange: () => void; // lets the page re-save its photo selection
  sharedWith: number; // other pages using this venue
}) {
  const [photos, setPhotos] = useState<EditorPhoto[] | null>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [over, setOver] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const queue = useRef<{ up: Upload; file: File }[]>([]);
  const running = useRef(0);

  useEffect(() => {
    let live = true;
    getPhotos(venueId).then((p) => live && setPhotos(p)).catch(() => live && setMsg("Photos couldn't be loaded. Reload the page."));
    return () => { live = false; };
  }, [venueId]);

  // A photo dropped next to the drop zone must not make the browser leave the editor.
  useEffect(() => {
    const stop = (e: DragEvent) => { if (e.dataTransfer?.types.includes("Files")) e.preventDefault(); };
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => { window.removeEventListener("dragover", stop); window.removeEventListener("drop", stop); };
  }, []);

  const pump = useCallback(() => {
    while (running.current < PARALLEL && queue.current.length) {
      const { up, file } = queue.current.shift()!;
      running.current++;
      const patch = (x: Partial<Upload>) => setUploads((u) => u.map((y) => (y.id === up.id ? { ...y, ...x } : y)));
      (async () => {
        try {
          const blob = await prepare(file);
          patch({ progress: 0.05 });
          const photo = await send(venueId, blob, captionFromName(file.name), (p) => patch({ progress: 0.05 + p * 0.9 }));
          setPhotos((ps) => [...(ps ?? []), photo]);
          setUploads((u) => u.filter((y) => y.id !== up.id));
          URL.revokeObjectURL(up.preview);
          onLibraryChange();
        } catch (e) {
          patch({ error: e instanceof Error ? e.message : "Upload failed." });
        } finally {
          running.current--;
          pump();
        }
      })();
    }
  }, [venueId, onLibraryChange]);

  const addFiles = useCallback((files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|hei[cf])$/i.test(f.name));
    if (!list.length) { setMsg("Drop photos (JPEG, PNG or WebP)."); return; }
    setMsg(null);
    const items = list.map((file) => ({
      file, up: { id: crypto.randomUUID(), name: file.name, progress: 0, preview: URL.createObjectURL(file) },
    }));
    setUploads((u) => [...u, ...items.map((i) => i.up)]);
    queue.current.push(...items);
    pump();
  }, [pump]);

  const run = async (fn: () => Promise<{ ok: boolean; error?: string }>, undo?: () => void) => {
    const r = await fn().catch(() => ({ ok: false, error: "Connection problem." }));
    if (!r.ok) { setMsg(r.error ?? "Something went wrong."); undo?.(); }
    return r.ok;
  };

  const reorder = (next: EditorPhoto[]) => {
    const prev = photos;
    setPhotos(next);
    run(() => reorderPhotos(venueId, next.map((p) => p.id)), () => setPhotos(prev)).then((ok) => ok && onLibraryChange());
  };
  const makeCover = (id: string) => {
    const prev = photos;
    setPhotos((ps) => ps!.map((p) => ({ ...p, is_cover: p.id === id })));
    run(() => setCover(venueId, id), () => setPhotos(prev));
  };
  const remove = async (ph: EditorPhoto) => {
    const where = sharedWith > 0 ? ` It will also disappear from the ${sharedWith} other page${sharedWith > 1 ? "s" : ""} using ${venueName}.` : "";
    if (!confirm(`Delete this photo from the venue library?${where}`)) return;
    const prev = photos;
    setPhotos((ps) => {
      const left = ps!.filter((p) => p.id !== ph.id);
      return ph.is_cover && left.length ? left.map((p, i) => ({ ...p, is_cover: i === 0 })) : left;
    });
    if (await run(() => deletePhoto(venueId, ph.id), () => setPhotos(prev))) {
      onHiddenChange(hidden.filter((x) => x !== ph.id));
    }
  };
  const toggleHidden = (id: string) =>
    onHiddenChange(hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id]);

  const shown = (photos ?? []).filter((p) => !hidden.includes(p.id)).length;
  useEffect(() => { if (photos) onCount?.(shown); }, [photos, shown, onCount]);

  return (
    <div className="photos">
      <div className="photos-head">
        <h3>Photos</h3>
        {photos && photos.length > 0 && (
          <span className="hint">
            {shown} of {photos.length} shown on this page · the first one is the large photo · ★ = photo in the page header
          </span>
        )}
      </div>

      {photos === null && !msg && <p className="hint">Loading photos…</p>}

      {photos && photos.length > 0 && (
        <SortableList items={photos} getId={(p) => p.id} onReorder={reorder} className="photo-grid" grid>
          {(ph, i, handle) => {
            const off = hidden.includes(ph.id);
            return (
              <figure className={`photo-tile${off ? " is-hidden" : ""}${i === 0 ? " is-first" : ""}`}>
                <div className="photo-img">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={ph.url} alt={ph.caption || venueName} loading="lazy" draggable={false} />
                  <DragHandle handle={handle} label="Drag to reorder photo" />
                  <div className="photo-tools">
                    <button type="button" className={`ptool${ph.is_cover ? " on" : ""}`} onClick={() => makeCover(ph.id)}
                      title={ph.is_cover ? "Header photo for this venue" : "Use in the page header"} aria-pressed={ph.is_cover}>★</button>
                    <button type="button" className="ptool" onClick={() => toggleHidden(ph.id)}
                      title={off ? "Show on this page" : "Hide on this page only"}>{off ? "Show" : "Hide"}</button>
                    <button type="button" className="ptool danger" onClick={() => remove(ph)} title="Delete from the library">✕</button>
                  </div>
                  {off && <span className="photo-flag">Hidden on this page</span>}
                  {i === 0 && !off && <span className="photo-flag main">Large photo</span>}
                </div>
                <CaptionInput photo={ph} onSaved={(caption) => setPhotos((ps) => ps!.map((p) => (p.id === ph.id ? { ...p, caption } : p)))}
                  onError={setMsg} />
              </figure>
            );
          }}
        </SortableList>
      )}

      {uploads.length > 0 && (
        <ul className="upload-list">
          {uploads.map((u) => (
            <li key={u.id} className={u.error ? "upload err" : "upload"}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u.preview} alt="" />
              <div>
                <span className="upload-name">{u.name}</span>
                {u.error ? <span className="upload-error">{u.error}</span>
                  : <span className="bar"><span style={{ width: `${Math.round(u.progress * 100)}%` }} /></span>}
              </div>
              {u.error && (
                <button type="button" className="admin-link" onClick={() => setUploads((x) => x.filter((y) => y.id !== u.id))}>Dismiss</button>
              )}
            </li>
          ))}
        </ul>
      )}

      <div
        className={`dropzone${over ? " over" : ""}`}
        role="button" tabIndex={0}
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), input.current?.click())}
        onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); }}
        onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); addFiles(e.clipboardData.files); } }}
      >
        <strong>Drop photos here</strong> or click to choose · you can also paste (Ctrl+V)
        <span className="hint">JPEG, PNG or WebP. Resized automatically; location data is removed.</span>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden
          onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
      </div>

      {msg && <p className="field-error" role="alert">{msg}</p>}
      {sharedWith > 0 && (
        <p className="hint">Photos belong to the venue, so the {sharedWith} other page{sharedWith > 1 ? "s" : ""} using {venueName} share them.
          Use “Hide” to leave a photo out of this page only.</p>
      )}
    </div>
  );
}

function CaptionInput({ photo, onSaved, onError }: {
  photo: EditorPhoto; onSaved: (c: string) => void; onError: (m: string) => void;
}) {
  const [val, setVal] = useState(photo.caption);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const last = useRef(photo.caption);
  const commit = async () => {
    if (val.trim() === last.current.trim()) return;
    setState("saving");
    const r = await setCaption(photo.id, val).catch(() => ({ ok: false as const, error: "Connection problem." }));
    if (r.ok) { last.current = val; onSaved(val.trim()); setState("saved"); setTimeout(() => setState("idle"), 1500); }
    else { onError(r.error); setState("idle"); }
  };
  useEffect(() => {
    const t = setTimeout(commit, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [val]);
  return (
    <figcaption className="photo-cap">
      <input value={val} onChange={(e) => setVal(e.target.value)} onBlur={commit} placeholder="Caption, e.g. Ballroom (dinner)"
        maxLength={200} aria-label="Photo caption" />
      {state !== "idle" && <span className="cap-state">{state === "saving" ? "…" : "✓"}</span>}
    </figcaption>
  );
}
