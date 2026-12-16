-- Failed password attempts on client pages, used to block password guessing.
-- No raw IP addresses are stored: only a keyed hash, and rows are deleted after 24 hours.
create table if not exists public.vm_unlock_attempts (
  id           bigint generated always as identity primary key,
  proposal_id  uuid not null references public.vm_proposals(id) on delete cascade,
  client_hash  text not null,                    -- HMAC of the visitor's IP, not reversible
  created_at   timestamptz not null default now()
);
create index if not exists vm_unlock_attempts_lookup_idx
  on public.vm_unlock_attempts (proposal_id, created_at desc);

alter table public.vm_unlock_attempts enable row level security;
revoke all on public.vm_unlock_attempts from anon, authenticated;
grant select, insert, delete on public.vm_unlock_attempts to service_role;
grant usage, select on sequence public.vm_unlock_attempts_id_seq to service_role;
