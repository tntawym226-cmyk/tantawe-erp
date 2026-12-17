-- Run this once on a project that already ran install.sql before
-- the workspaces trigger existed. Safe to run twice.

-- A book written without a tenant gets the caller's tenant automatically.
-- Without this, the app's own insert (user_id + data only) is refused by
-- workspaces_tenant_insert, and a book written by an older build lands with
-- tenant_id empty, which means its owner stops seeing it.
create or replace function public.workspaces_tenant_default()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.tenant_id is null then
    new.tenant_id := public.current_tenant();
  end if;
  return new;
end $$;

drop trigger if exists workspaces_tenant_default on public.workspaces;
create trigger workspaces_tenant_default
  before insert or update on public.workspaces
  for each row execute function public.workspaces_tenant_default();
