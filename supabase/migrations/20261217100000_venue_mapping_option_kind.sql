-- Editor: remember which standard option-status wording was chosen.
alter table public.vm_proposal_venues add column if not exists option_kind text;
