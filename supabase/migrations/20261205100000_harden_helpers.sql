-- Security advisor follow-up: pin search_path on the remaining helper functions,
-- keep Supabase's rls_auto_enable() out of the API, and let concierge agents read
-- concierge/ancillary invoices (never hospital commission) so their dashboard is accurate.

alter function private.require(boolean, text) set search_path = '';
alter function private.next_stages(text) set search_path = '';
alter function private.pretty(text) set search_path = '';
alter function private.money(numeric, text) set search_path = '';
alter function private.commission_rate(int, boolean) set search_path = '';
alter function private.quarter_start() set search_path = '';
alter function private.touch_updated_at() set search_path = '';
alter function private.events_guard() set search_path = '';

do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

drop policy invoices_read on public.invoices;
create policy invoices_read on public.invoices for select to authenticated using (
  private.can_see_case(case_id)
  and ((select private.my_role()) <> 'HOSPITAL_USER' or type = 'HOSPITAL_COMMISSION')
  and ((select private.my_role()) not in ('PATIENT', 'CONCIERGE_AGENT') or type <> 'HOSPITAL_COMMISSION')
);
