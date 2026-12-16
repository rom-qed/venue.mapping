// Shared between the editor (client) and its server actions. No server-only imports.

export type Keyed<T> = T & { _k: string };
export const key = () => Math.random().toString(36).slice(2, 10);

export type OptionKind =
  | "held_until"
  | "second"
  | "shared_until"
  | "permanent"
  | "available_on"
  | "tbc"
  | "custom";

export const OPTION_KINDS: { kind: OptionKind; label: string; needs: "date" | "text" | null }[] = [
  { kind: "held_until", label: "Option held until…", needs: "date" },
  { kind: "second", label: "Second option", needs: null },
  { kind: "shared_until", label: "Shared option until…", needs: "date" },
  { kind: "permanent", label: "Permanent option", needs: null },
  { kind: "available_on", label: "Available on…", needs: "text" },
  { kind: "tbc", label: "Availability to be confirmed", needs: null },
  { kind: "custom", label: "Other wording…", needs: "text" },
];

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** Full wording shown in the venue section. */
export function optionText(kind: OptionKind | null, date: string | null, text: string | null): string | null {
  switch (kind) {
    case "held_until": return date ? `Option held until ${formatDate(date)}` : "Option held";
    case "second": return "Second option";
    case "shared_until": return date ? `Shared option until ${formatDate(date)}` : "Shared option";
    case "permanent": return "Permanent option";
    case "available_on": return text ? `Available on ${text}` : "Available";
    case "tbc": return "Availability to be confirmed";
    case "custom": return text || null;
    default: return text || null;
  }
}

/** Short wording for the comparison table. */
export function optionShort(kind: OptionKind | null, date: string | null, text: string | null): string {
  switch (kind) {
    case "held_until": return date ? `Held until ${formatDate(date)}` : "Option held";
    case "shared_until": return date ? `Shared until ${formatDate(date)}` : "Shared option";
    case "available_on": return text ? `Available on ${text}` : "Available";
    default: return optionText(kind, date, text) ?? "–";
  }
}

/** Comparison rows whose values are filled automatically, never typed. */
export const AUTO_ROWS = ["Option status"];

export type EditorVenue = {
  pvId: string;
  venueId: string;
  usage: number; // number of OTHER pages using this venue
  name: string;
  tagline: string;
  address: string;
  website: string;
  latitude: number | null;
  longitude: number | null;
  option_kind: OptionKind | null;
  option_date: string; // yyyy-mm-dd or ""
  option_text: string;
  travel_text: string;
  description: string; // per page (description_override, prefilled from library)
  pros: Keyed<{ text: string }>[];
  cons: Keyed<{ text: string }>[];
  pricing_rows: Keyed<{ label: string; content: string }>[];
  total: string; // as typed
  currency: string;
  total_label: string;
  extra_rows: Keyed<{ label: string; content: string }>[];
  footnotes: Keyed<{ text: string }>[];
  comparison: Record<string, string>;
  hidden_photos: string[]; // library photo ids NOT shown on this page
};

export type EditorProposal = {
  id: string;
  slug: string;
  status: "draft" | "published" | "archived";
  has_password: boolean;
  expires_at: string | null; // yyyy-mm-dd
  updated_at: string;
  updated_by: string | null;
  client_name: string;
  title: string;
  subtitle: string;
  dates_text: string;
  guests_text: string;
  format_text: string;
  city: string;
  reference_point: string;
  intro: string;
  vat_note: string;
  contact_name: string;
  contact_email: string;
  brief: Keyed<{ label: string; value: string }>[];
  programme: Keyed<{ time: string; label: string }>[];
  comparison_rows: Keyed<{ label: string }>[];
  other_venues: Keyed<{ name: string; reason: string }>[];
  next_steps: Keyed<{ title: string; text: string }>[];
  venues: EditorVenue[];
};

export const CURRENCIES = ["EUR", "GBP", "USD", "CHF", "TRY", "DKK", "SEK", "PLN", "CZK"];

/** "14 655", "14.655,50", "14,655.50" → number; "" → null; garbage → NaN */
export function parseAmount(input: string): number | null {
  const s = input.replace(/[€$£\s]|EUR|GBP|USD/gi, "").trim();
  if (!s) return null;
  let norm: string;
  if (/,\d{1,2}$/.test(s)) norm = s.replace(/\./g, "").replace(",", "."); // 14.655,50
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) norm = s.replace(/\./g, ""); // 16.955 = sixteen thousand
  else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) norm = s.replace(/,/g, ""); // 14,655.50
  else if (/^\d+,\d{3}$/.test(s)) norm = s.replace(",", ""); // 14655,000? treat comma+3 as thousands
  else norm = s.replace(/,/g, ".");
  if (!/^\d+(\.\d+)?$/.test(norm)) return NaN;
  const n = Number(norm);
  return Number.isFinite(n) ? n : NaN;
}
