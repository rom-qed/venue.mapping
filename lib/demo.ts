import "server-only";
import { hashPassword } from "./auth";
import type { Photo, ProposalPage, ProposalVenue, Venue } from "./types";

// Local-only demo page (VM_DEMO=1). Placeholder content, not real venues or prices.
// Password: demo

let cachedHash: string | null = null;

function placeholder(label: string, hue: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="100%" height="100%" fill="hsl(${hue},25%,55%)"/><text x="50%" y="50%" fill="white" font-family="sans-serif" font-size="48" text-anchor="middle" dominant-baseline="middle">${label}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

function photos(prefix: string, captions: string[], hue: number): Photo[] {
  return captions.map((c, i) => ({
    id: `${prefix}-${i}`, url: placeholder(c, hue + i * 12), caption: c, is_cover: i === 0,
  }));
}

function venue(n: number, lat: number, lng: number): Venue {
  return {
    id: `v${n}`, slug: `demo-venue-${n}`, name: `Demo Venue ${String.fromCharCode(64 + n)}`,
    tagline: "Placeholder tagline describing the venue in one line",
    description:
      "Placeholder description. This paragraph shows how a longer venue description will look on the page, with a few sentences about the setting, the spaces and why it suits the event.",
    address: "Placeholder street 1, 1000 Brussels", city: "Brussels", country: "Belgium",
    latitude: lat, longitude: lng, website: null,
  };
}

function option(n: number, v: Venue, total: number | null): ProposalVenue {
  return {
    id: `pv${n}`, sort_order: n, option_label: `Option ${n}`,
    availability_text: n === 3 ? "Second option" : "Option held until 15 January 2027",
    option_deadline: null, travel_text: "Approx. 10 minutes from the reference hotel",
    description_override: null,
    pros: ["Central location", "Spaces fit the expected number of guests"],
    cons: ["Placeholder drawback"],
    pricing_rows: [
      { label: "Venue", content: "Exclusive use of the main room" },
      { label: "Welcome drinks", content: "Sparkling wine on arrival" },
      { label: "Dinner", content: "3-course seated dinner\nMenu to be selected" },
      { label: "Drinks", content: "Unlimited soft drinks, wine and beer for 4 hours" },
      { label: "AV", content: "TBC" },
    ],
    total_amount: total, currency: "EUR", total_label: "Total (excl. VAT)",
    extra_rows: n === 1 ? [{ label: "Bedrooms", content: "Single occupancy – 000 €\nDouble occupancy – 000 €" }] : [],
    footnotes: ["Placeholder footnote, e.g. prices are based on current rates."],
    comparison: {
      Setting: ["Hotel", "Restaurant", "Historic building"][n - 1],
      "Travel time": "~10 min",
      Dinner: "3 courses",
      AV: "TBC",
      "Option held until": n === 3 ? "Second option" : "15 January 2027",
    },
    venue: v,
    photos: photos(`p${n}`, [
      ["Main room", "Reception area", "Terrace", "Dining set-up", "Bar", "Entrance", "Garden"],
      ["Main room", "Reception area", "Terrace"],
      ["Main room", "Reception area", "Terrace", "Dining set-up"],
    ][n - 1], 180 + n * 30),
  };
}

export function demoPage(): ProposalPage {
  cachedHash ??= hashPassword("demo");
  const venues = [
    option(1, venue(1, 50.8466, 4.3528), 12345),
    option(2, venue(2, 50.8386, 4.3755), null),
    option(3, venue(3, 50.8503, 4.3517), 9876.5),
  ];
  return {
    proposal: {
      id: "demo", slug: "demo", password_hash: cachedHash, status: "published",
      client_name: "Demo client", title: "Demo Conference 2027 – Gala dinner",
      subtitle: "Venue mapping", dates_text: "Monday 18 October 2027",
      guests_text: "Approx. 120 guests", format_text: "Welcome reception and seated dinner",
      city: "Brussels", intro: null, vat_note: "All prices excluding VAT",
      reference_point: "the reference hotel",
      brief: [
        { label: "Date", value: "Monday 18 October 2027" },
        { label: "Guests", value: "Approx. 120" },
        { label: "Format", value: "Welcome reception, followed by a seated gala dinner" },
        { label: "Catering", value: "Sparkling wine on arrival, dinner with wine" },
        { label: "AV", value: "Background music, microphones for speeches (TBC)" },
      ],
      programme: [
        { time: "19:30", label: "Welcome drinks" },
        { time: "20:00", label: "Gala dinner" },
        { time: "During dinner", label: "Speeches" },
      ],
      comparison_rows: ["Setting", "Travel time", "Dinner", "AV", "Option held until"],
      other_venues: [
        { name: "Placeholder venue X", reason: "Not available" },
        { name: "Placeholder venue Y", reason: "Not suitable" },
        { name: "Placeholder venue Z", reason: "No reply" },
      ],
      next_steps: [
        { title: "Choose your venue", text: "Options are held until the dates shown for each venue." },
        { title: "QED secures the booking", text: "We confirm the option in writing and finalise the contract with the venue." },
        { title: "QED confirms the details", text: "Menu and drinks, seating, AV and all practical arrangements." },
      ],
      contact_name: "Your QED contact", contact_email: null, expires_at: null,
    },
    venues,
  };
}
