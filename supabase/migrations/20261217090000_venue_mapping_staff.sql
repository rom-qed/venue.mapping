-- Coordinator area: remember who created / last changed a page or venue.
alter table public.vm_proposals
  add column if not exists created_by text,
  add column if not exists updated_by text;
alter table public.vm_venues
  add column if not exists created_by text,
  add column if not exists updated_by text;
