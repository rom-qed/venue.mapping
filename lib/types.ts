export type LabelValue = { label: string; value: string };
export type LabelContent = { label: string; content: string };
export type ProgrammeItem = { time: string; label: string };
export type OtherVenue = { name: string; reason: string };
export type NextStep = { title: string; text: string };

export type Proposal = {
  id: string;
  slug: string;
  password_hash: string | null;
  status: "draft" | "published" | "archived";
  client_name: string;
  title: string;
  subtitle: string | null;
  dates_text: string | null;
  guests_text: string | null;
  format_text: string | null;
  city: string | null;
  intro: string | null;
  vat_note: string | null;
  reference_point: string | null;
  brief: LabelValue[];
  programme: ProgrammeItem[];
  comparison_rows: string[];
  other_venues: OtherVenue[];
  next_steps: NextStep[];
  contact_name: string | null;
  contact_email: string | null;
  expires_at: string | null;
};

export type Venue = {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  latitude: number | null;
  longitude: number | null;
  website: string | null;
};

export type Photo = { id: string; url: string; caption: string | null; is_cover: boolean };

export type ProposalVenue = {
  id: string;
  sort_order: number;
  option_label: string | null;
  availability_text: string | null;
  option_deadline: string | null;
  travel_text: string | null;
  description_override: string | null;
  pros: string[];
  cons: string[];
  pricing_rows: LabelContent[];
  total_amount: number | null;
  currency: string;
  total_label: string | null;
  extra_rows: LabelContent[];
  footnotes: string[];
  comparison: Record<string, string>;
  venue: Venue;
  photos: Photo[];
};

export type ProposalPage = { proposal: Proposal; venues: ProposalVenue[] };
