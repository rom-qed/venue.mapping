-- This Supabase project does not grant new tables to service_role automatically.
-- Give the server (secret key = service_role) access to the venue mapping tables only.
-- anon and authenticated keep no access.
grant usage on schema public to service_role;
grant select, insert, update, delete
  on public.vm_venues, public.vm_venue_photos, public.vm_proposals, public.vm_proposal_venues
  to service_role;
grant execute on function public.vm_set_updated_at() to service_role;
