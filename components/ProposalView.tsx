import Image from "next/image";
import Gallery from "./Gallery";
import Multiline from "./Multiline";
import SiteFooter from "./SiteFooter";
import { directionsUrl, formatAmount, mapEmbedUrl } from "@/lib/format";
import type { ProposalPage, ProposalVenue } from "@/lib/types";

const anchor = (pv: ProposalVenue) => `venue-${pv.venue.slug}`;

export default function ProposalView({ page }: { page: ProposalPage }) {
  const { proposal: p, venues } = page;
  const hasGlance = p.brief.length > 0 || p.programme.length > 0;
  const hasComparison = p.comparison_rows.length > 0 && venues.length > 1;
  const cover = venues.flatMap((v) => v.photos.filter((ph) => ph.is_cover).slice(0, 1)).slice(0, 4);

  return (
    <>
      <header className="p-hero">
        <div className="container">
          <Image src="/qed-logo-white.png" alt="QED" width={100} height={49} priority />
          {p.subtitle && <p className="p-eyebrow">{p.subtitle}</p>}
          <h1>{p.title}</h1>
          <ul className="p-facts">
            {p.dates_text && <li>{p.dates_text}</li>}
            {p.guests_text && <li>{p.guests_text}</li>}
            {p.format_text && <li>{p.format_text}</li>}
            {p.city && <li>{p.city}</li>}
          </ul>
          {venues.length > 0 && (
            <p className="p-venue-list">{venues.map((v) => v.venue.name).join("  ·  ")}</p>
          )}
          {p.vat_note && <p className="p-vat">{p.vat_note}</p>}
        </div>
        {cover.length > 0 && (
          <div className="p-hero-strip" aria-hidden="true">
            {cover.map((ph) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={ph.id} src={ph.url} alt="" />
            ))}
          </div>
        )}
      </header>

      {venues.length > 1 && (
        <nav className="p-nav" aria-label="Venue options">
          <div className="container p-nav-inner">
            {hasGlance && <a href="#at-a-glance">At a glance</a>}
            {venues.map((v) => (
              <a key={v.id} href={`#${anchor(v)}`}>
                {v.option_label && <span className="p-nav-option">{v.option_label}</span>}
                {v.venue.name}
              </a>
            ))}
            {hasComparison && <a href="#comparison">Comparison</a>}
            {p.next_steps.length > 0 && <a href="#next-steps">Next steps</a>}
          </div>
        </nav>
      )}

      <main>
        {p.intro && (
          <section className="container section-sm">
            <p className="p-intro"><Multiline text={p.intro} /></p>
          </section>
        )}

        {hasGlance && (
          <section id="at-a-glance" className="container section">
            <h2>Event at a glance</h2>
            <p className="p-lead">The brief shared with each venue</p>
            <div className="glance">
              {p.brief.length > 0 && (
                <dl className="card glance-brief">
                  {p.brief.map((b) => (
                    <div key={b.label}>
                      <dt>{b.label}</dt>
                      <dd><Multiline text={b.value} /></dd>
                    </div>
                  ))}
                </dl>
              )}
              {p.programme.length > 0 && (
                <div className="card glance-programme">
                  <h3>Programme</h3>
                  <ol>
                    {p.programme.map((item, i) => (
                      <li key={i}>
                        <span className="time">{item.time}</span>
                        <span>{item.label}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          </section>
        )}

        {venues.map((v, i) => (
          <VenueSection key={v.id} pv={v} alt={i % 2 === 0} />
        ))}

        {hasComparison && (
          <section id="comparison" className="container section">
            <h2>Side-by-side comparison</h2>
            <div className="table-scroll">
              <table className="compare">
                <thead>
                  <tr>
                    <th scope="col"><span className="sr-only">Criteria</span></th>
                    {venues.map((v) => (
                      <th key={v.id} scope="col">
                        {v.option_label && <span className="compare-option">{v.option_label}</span>}
                        {v.venue.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {p.comparison_rows.map((row) => (
                    <tr key={row}>
                      <th scope="row">{row}</th>
                      {venues.map((v) => (
                        <td key={v.id}>{v.comparison[row] ?? "–"}</td>
                      ))}
                    </tr>
                  ))}
                  <tr className="compare-total">
                    <th scope="row">Total (excl. VAT)</th>
                    {venues.map((v) => (
                      <td key={v.id}>{formatAmount(v.total_amount, v.currency) ?? "To be confirmed"}</td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        )}

        {p.other_venues.length > 0 && (
          <section className="container section">
            <h2>Other venues considered</h2>
            <ul className="others">
              {p.other_venues.map((o) => (
                <li key={o.name} className="card">
                  <span className="others-name">{o.name}</span>
                  <span className="others-reason">{o.reason}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {p.next_steps.length > 0 && (
          <section id="next-steps" className="p-next">
            <div className="container section">
              <h2>Next steps</h2>
              <ol className="steps">
                {p.next_steps.map((s, i) => (
                  <li key={i}>
                    <span className="step-num">{i + 1}</span>
                    <div>
                      <h3>{s.title}</h3>
                      <p><Multiline text={s.text} /></p>
                    </div>
                  </li>
                ))}
              </ol>
              {(p.contact_name || p.contact_email) && (
                <p className="p-contact">
                  Questions? Contact {p.contact_name}
                  {p.contact_email && (
                    <>
                      {" "}at <a href={`mailto:${p.contact_email}`}>{p.contact_email}</a>
                    </>
                  )}
                  .
                </p>
              )}
            </div>
          </section>
        )}
      </main>

      <SiteFooter />
    </>
  );
}

function VenueSection({ pv, alt }: { pv: ProposalVenue; alt: boolean }) {
  const v = pv.venue;
  const description = pv.description_override ?? v.description;
  const total = formatAmount(pv.total_amount, pv.currency);
  const hasMap = v.latitude !== null && v.longitude !== null;
  const mapQuery = [v.name, v.address].filter(Boolean).join(", ");
  const hasMain = !!description || pv.pros.length > 0 || pv.cons.length > 0;

  return (
    <section id={anchor(pv)} className={alt ? "venue venue-alt" : "venue"}>
      <div className="container section">
        <header className="venue-head">
          {pv.option_label && <p className="venue-option">{pv.option_label}</p>}
          <h2>{v.name}</h2>
          {v.tagline && <p className="venue-tagline">{v.tagline}</p>}
          {pv.availability_text && <p className="badge">{pv.availability_text}</p>}
        </header>

        <Gallery photos={pv.photos} venueName={v.name} />

        <div className={hasMain ? "venue-grid" : "venue-grid venue-grid-solo"}>
          {hasMain && (
          <div className="venue-main">
            {description && (
              <div className="venue-description">
                <Multiline text={description} />
              </div>
            )}
            {(pv.pros.length > 0 || pv.cons.length > 0) && (
              <div className="proscons">
                {pv.pros.length > 0 && (
                  <div className="card pros">
                    <h3>Pros</h3>
                    <ul>{pv.pros.map((t, i) => <li key={i}>{t}</li>)}</ul>
                  </div>
                )}
                {pv.cons.length > 0 && (
                  <div className="card cons">
                    <h3>Cons</h3>
                    <ul>{pv.cons.map((t, i) => <li key={i}>{t}</li>)}</ul>
                  </div>
                )}
              </div>
            )}
          </div>
          )}

          <aside className="card venue-location">
            <div className="venue-location-text">
              <h3>Location</h3>
              {v.address && <p className="venue-address">{v.address}</p>}
              {pv.travel_text && <p className="venue-travel">{pv.travel_text}</p>}
              {mapQuery && (
                <a href={directionsUrl(mapQuery)} target="_blank" rel="noopener noreferrer">
                  Open in Google Maps →
                </a>
              )}
            </div>
            {hasMap && (
              <iframe
                className="venue-map"
                title={`Map of ${v.name}`}
                src={mapEmbedUrl(v.latitude!, v.longitude!)}
                loading="lazy"
              />
            )}
          </aside>
        </div>

        {(pv.pricing_rows.length > 0 || pv.extra_rows.length > 0) && (
          <div className="pricing">
            <h3>What&apos;s included</h3>
            <table className="pricing-table">
              <tbody>
                {pv.pricing_rows.map((r, i) => (
                  <tr key={i}>
                    <th scope="row">{r.label}</th>
                    <td><Multiline text={r.content} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="pricing-total">
              <span>{pv.total_label ?? "Total (excl. VAT)"}</span>
              <span className={total ? "" : "pending"}>{total ?? "To be confirmed"}</span>
            </div>
            {pv.extra_rows.length > 0 && (
              <table className="pricing-table pricing-extra">
                <tbody>
                  {pv.extra_rows.map((r, i) => (
                    <tr key={i}>
                      <th scope="row">{r.label}</th>
                      <td><Multiline text={r.content} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {pv.footnotes.length > 0 && (
              <ul className="footnotes">
                {pv.footnotes.map((f, i) => <li key={i}>{f}</li>)}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
