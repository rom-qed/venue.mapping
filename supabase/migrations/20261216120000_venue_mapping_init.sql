-- Venue mapping: initial schema
-- Shared Supabase project ("QED"): every object is prefixed vm_ / venue-mapping.
-- Security model: RLS is enabled on every table with NO policies, so the anon and
-- authenticated roles can read nothing. Only the website server, using the secret
-- (service role) key stored in Vercel, reads and writes this data.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.vm_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Venue library: reusable facts about a venue (same for every client)
-- ---------------------------------------------------------------------------
create table public.vm_venues (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,            -- e.g. four-seasons-bosphorus
  name          text not null,
  tagline       text,                            -- one line, e.g. "Palace hotel on the Bosphorus"
  description   text,                            -- default description, can be overridden per proposal
  address       text,
  city          text,
  country       text,
  latitude      double precision,
  longitude     double precision,
  website       text,
  internal_notes text,                           -- QED only, never shown to clients
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.vm_venue_photos (
  id            uuid primary key default gen_random_uuid(),
  venue_id      uuid not null references public.vm_venues(id) on delete cascade,
  storage_path  text not null,                   -- path inside the venue-mapping bucket
  caption       text,                            -- e.g. "Bosphorus Ballroom (dinner)"
  sort_order    integer not null default 0,
  is_cover      boolean not null default false,
  credit        text,                            -- photo source, if needed
  created_at    timestamptz not null default now()
);
create index vm_venue_photos_venue_idx on public.vm_venue_photos (venue_id, sort_order);

-- ---------------------------------------------------------------------------
-- Proposals: one per client request (one page, one link, one password)
-- ---------------------------------------------------------------------------
create table public.vm_proposals (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique,          -- URL part, includes a random suffix
  password_hash   text,                          -- never the plain password
  status          text not null default 'draft'
                  check (status in ('draft', 'published', 'archived')),
  client_name     text not null,
  title           text not null,                 -- e.g. "ACCIS – WCCRC 2027 Gala dinner"
  subtitle        text,                          -- e.g. "Venue mapping"
  dates_text      text,                          -- free text: "Monday 18 October 2027" or two weeks
  guests_text     text,                          -- e.g. "Approx. 120 guests"
  format_text     text,                          -- e.g. "Welcome reception and seated dinner"
  city            text,
  intro           text,
  vat_note        text default 'All prices excluding VAT',
  reference_point text,                          -- e.g. "The Ritz-Carlton" (travel times are from here)
  brief           jsonb not null default '[]',   -- [{label, value}]
  programme       jsonb not null default '[]',   -- [{time, label}]
  comparison_rows jsonb not null default '[]',   -- [label] rows of the side-by-side table
  other_venues    jsonb not null default '[]',   -- [{name, reason}]
  next_steps      jsonb not null default '[]',   -- [{title, text}]
  contact_name    text,                          -- QED contact shown on the page
  contact_email   text,
  expires_at      timestamptz,                   -- optional: page stops opening after this
  internal_notes  text,                          -- QED only, never shown to clients
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- A venue as proposed in one proposal: client-specific status, pricing, pros/cons
create table public.vm_proposal_venues (
  id                   uuid primary key default gen_random_uuid(),
  proposal_id          uuid not null references public.vm_proposals(id) on delete cascade,
  venue_id             uuid not null references public.vm_venues(id) on delete restrict,
  sort_order           integer not null default 0,
  option_label         text,                     -- e.g. "Option 1"
  availability_text    text,                     -- e.g. "Option held until December 2026", "Second option"
  option_deadline      date,                     -- for "Next steps" and reminders
  travel_text          text,                     -- e.g. "Approx. 5–10 minutes from The Ritz-Carlton"
  description_override text,                     -- replaces the library description on this page
  pros                 jsonb not null default '[]',  -- [text]
  cons                 jsonb not null default '[]',  -- [text]
  photo_ids            uuid[],                   -- null = all venue photos, else this selection in order
  pricing_rows         jsonb not null default '[]',  -- [{label, content}] flexible "What's included"
  total_amount         numeric(12, 2),           -- null = not yet known
  currency             text not null default 'EUR',
  total_label          text default 'Total (excl. VAT)',
  extra_rows           jsonb not null default '[]',  -- [{label, content}] e.g. bedroom rates, shown after total
  footnotes            jsonb not null default '[]',  -- [text]
  comparison           jsonb not null default '{}',  -- {row label: value} for the side-by-side table
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (proposal_id, venue_id)
);
create index vm_proposal_venues_proposal_idx on public.vm_proposal_venues (proposal_id, sort_order);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create trigger vm_venues_updated_at before update on public.vm_venues
  for each row execute function public.vm_set_updated_at();
create trigger vm_proposals_updated_at before update on public.vm_proposals
  for each row execute function public.vm_set_updated_at();
create trigger vm_proposal_venues_updated_at before update on public.vm_proposal_venues
  for each row execute function public.vm_set_updated_at();

-- ---------------------------------------------------------------------------
-- Row level security: on, with no policies = no access for anon/authenticated
-- ---------------------------------------------------------------------------
alter table public.vm_venues          enable row level security;
alter table public.vm_venue_photos    enable row level security;
alter table public.vm_proposals       enable row level security;
alter table public.vm_proposal_venues enable row level security;

revoke all on public.vm_venues, public.vm_venue_photos, public.vm_proposals, public.vm_proposal_venues
  from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Photo storage: private bucket, served through short-lived signed URLs
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('venue-mapping', 'venue-mapping', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
