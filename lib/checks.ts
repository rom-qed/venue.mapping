// Pre-publish checks. Pure functions: used live in the editor and again on the server at publish time.
import { AUTO_ROWS, formatDate, parseAmount, type EditorProposal } from "./editor-types";

export type Check = { level: "error" | "warning"; text: string; target: string };

const MONTHS = "january|february|march|april|may|june|july|august|september|october|november|december";
const DATE_IN_TEXT = new RegExp(`\\b(?:(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?)?(${MONTHS})\\s+(\\d{4})\\b`, "gi");

const startOfToday = (now: Date) => new Date(now.getFullYear(), now.getMonth(), now.getDate());
const daysUntil = (iso: string, now: Date) =>
  Math.round((new Date(iso + "T00:00:00").getTime() - startOfToday(now).getTime()) / 86_400_000);

/** Dates written in free text ("held until 4 November 2026") that are already past. */
function pastDatesIn(text: string, now: Date): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(DATE_IN_TEXT)) {
    let d = new Date(`${m[2]} ${m[1] ?? 1}, ${m[3]}`);
    if (Number.isNaN(d.getTime())) continue;
    if (!m[1]) d = new Date(d.getFullYear(), d.getMonth() + 1, 0); // "December 2026" = until the end of the month
    if (d < startOfToday(now)) out.push(m[0]);
  }
  return out;
}

/**
 * @param visiblePhotos venueId → number of photos shown on this page; a venue missing from the map is not checked.
 */
export function runChecks(p: EditorProposal, visiblePhotos: Record<string, number>, now = new Date()): Check[] {
  const c: Check[] = [];
  const err = (text: string, target: string) => c.push({ level: "error", text, target });
  const warn = (text: string, target: string) => c.push({ level: "warning", text, target });

  if (!p.client_name.trim()) err("The client name is missing.", "event");
  if (!p.title.trim()) err("The event title is missing.", "event");
  if (!p.dates_text.trim()) warn("No event date.", "event");
  if (!p.contact_name.trim() || !p.contact_email.trim()) warn("No QED contact on the page: the client won't know who to reply to.", "event");
  if (!p.venues.length) err("No venues on the page yet.", "venues");

  for (const v of p.venues) {
    const name = v.name.trim() || "A venue";
    const at = `v-${v.pvId}`;
    if (!v.name.trim()) err("A venue has no name.", at);

    // Availability
    if (!v.option_kind) warn(`${name}: no option status.`, at);
    if ((v.option_kind === "held_until" || v.option_kind === "shared_until")) {
      if (!v.option_date) err(`${name}: the option status needs a date.`, at);
      else {
        const d = daysUntil(v.option_date, now);
        if (d < 0) err(`${name}: the option expired on ${formatDate(v.option_date)}. Extend it with the venue or change the status.`, at);
        else if (d <= 7) warn(`${name}: the option expires ${d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days`} (${formatDate(v.option_date)}).`, at);
      }
    }
    if (v.option_kind === "custom" || v.option_kind === "available_on") {
      const t = v.option_text;
      for (const d of pastDatesIn(t, now)) warn(`${name}: the status mentions a date that has passed (${d}).`, at);
      if (/\b(second|shared)\b/i.test(t) && /\b(held until|first option|permanent)\b/i.test(t))
        warn(`${name}: the status wording looks contradictory (“${t.trim()}”).`, at);
      if (v.option_kind === "custom" && /\buntil\b/i.test(t))
        warn(`${name}: the hold is typed as free text. Choose “Option held until…” with the exact date, so the page warns you before it expires.`, at);
      if (!t.trim()) err(`${name}: the option status wording is empty.`, at);
    }

    for (const [row, cell] of Object.entries(v.comparison ?? {}))
      if (!AUTO_ROWS.includes(row)) for (const d of pastDatesIn(cell, now)) warn(`${name}: “${row}” in the comparison mentions a past date (${d}).`, "comparison");

    // Price
    const amount = parseAmount(v.total);
    if (Number.isNaN(amount)) err(`${name}: the total isn't a number.`, at);
    else if (amount === null) warn(`${name}: no total, the client will see “To be confirmed”.`, at);
    if (!v.pricing_rows.some((r) => r.label.trim() || r.content.trim())) warn(`${name}: “What's included” is empty.`, at);

    // Presentation
    if (visiblePhotos[v.venueId] === 0) warn(`${name}: no photos on the page.`, at);
    if (v.latitude == null || v.longitude == null) warn(`${name}: not on the map yet (use “Find on map”).`, at);
    if (!v.description.trim() && !v.pros.some((x) => x.text.trim())) warn(`${name}: no description and no pros.`, at);
    if (p.reference_point.trim() && !v.travel_text.trim()) warn(`${name}: no travel time from ${p.reference_point.trim()}.`, at);
  }

  // Comparison table
  const rows = p.comparison_rows.map((r) => r.label.trim()).filter((l) => l && !AUTO_ROWS.includes(l));
  if (p.venues.length > 1) {
    const empty = rows.flatMap((l) => p.venues.filter((v) => !(v.comparison[l] ?? "").trim()).map((v) => `${l} / ${v.name || "venue"}`));
    if (empty.length) warn(`Comparison table: ${empty.length} empty cell${empty.length > 1 ? "s" : ""} (${empty.slice(0, 3).join(", ")}${empty.length > 3 ? "…" : ""}).`, "comparison");
  }
  if (!p.next_steps.some((s) => s.title.trim() || s.text.trim())) warn("No next steps.", "next");
  for (const s of p.next_steps) for (const d of pastDatesIn(`${s.title} ${s.text}`, now))
    warn(`Next steps mention a date that has passed (${d}).`, "next");

  return c;
}
