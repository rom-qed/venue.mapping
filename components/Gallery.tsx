"use client";

import { useCallback, useEffect, useState } from "react";
import type { Photo } from "@/lib/types";

const MAX_TILES = 5;

export default function Gallery({ photos, venueName }: { photos: Photo[]; venueName: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const step = useCallback(
    (d: number) => setOpen((i) => (i === null ? i : (i + d + photos.length) % photos.length)),
    [photos.length],
  );

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, close, step]);

  if (!photos.length) return null;

  return (
    <>
      <div className={`gallery gallery-${Math.min(photos.length, MAX_TILES)}`}>
        {photos.slice(0, MAX_TILES).map((p, i) => {
          const more = i === MAX_TILES - 1 ? photos.length - MAX_TILES : 0;
          return (
            <figure key={p.id} className="gallery-item">
              <button
                type="button"
                onClick={() => setOpen(i)}
                aria-label={more > 0 ? `View all ${photos.length} photos` : `Enlarge photo: ${p.caption ?? venueName}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={p.caption ?? venueName} loading="lazy" />
                {more > 0 && <span className="gallery-more">+{more} photos</span>}
              </button>
              {p.caption && more === 0 && <figcaption>{p.caption}</figcaption>}
            </figure>
          );
        })}
      </div>

      {open !== null && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={`${venueName} photos`} onClick={close}>
          <button type="button" className="lightbox-close" onClick={close} aria-label="Close">×</button>
          {photos.length > 1 && (
            <button type="button" className="lightbox-nav prev" aria-label="Previous photo"
              onClick={(e) => { e.stopPropagation(); step(-1); }}>‹</button>
          )}
          <figure onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photos[open].url} alt={photos[open].caption ?? venueName} />
            <figcaption>
              {photos[open].caption}
              <span className="lightbox-count">{open + 1} / {photos.length}</span>
            </figcaption>
          </figure>
          {photos.length > 1 && (
            <button type="button" className="lightbox-nav next" aria-label="Next photo"
              onClick={(e) => { e.stopPropagation(); step(1); }}>›</button>
          )}
        </div>
      )}
    </>
  );
}
