-- PR #12 review fixes:
--  1. record_payment locks the invoice row and rejects overpayment.
--  2. Commission volume counts cases by the date they converted, not their last edit.
--  3. people() only returns people the caller is allowed to know about.

-- 1. Payments ------------------------------------------------------------------
create or replace function public.record_payment(p_invoice bigint, p_amount numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.invoices; v_paid numeric; v_status text;
begin
  select * into i from public.invoices where id = p_invoice for update;
  perform private.require(found and private.can_see_case(i.case_id), 'Invoice not found');
  perform private.require(private.my_role() in ('SUPER_ADMIN','CENTER_MANAGER','COORDINATOR'), 'Forbidden');
  perform private.require(p_amount > 0, 'Payment must be positive');
  perform private.require(i.status not in ('VOID','PAID'), 'Invoice is ' || lower(i.status));
  perform private.require(p_amount <= i.amount - i.paid_amount + 0.01,
    'Payment exceeds the outstanding balance of ' || private.money(i.amount - i.paid_amount, i.currency));
  v_paid := least(i.paid_amount + p_amount, i.amount);
  v_status := case when v_paid >= i.amount - 0.01 then 'PAID' else 'PARTIAL' end;
  update public.invoices set paid_amount = v_paid, status = v_status, paid_at = case when v_status = 'PAID' then now() end where id = p_invoice;
  perform set_config('livya.workflow', 'on', true);
  perform private.log_event(i.case_id, 'BILLING', 'Payment ' || private.money(p_amount, i.currency) || ' on ' || i.invoice_no || ' (' || v_status || ')');
  perform set_config('livya.workflow', 'off', true);
end $$;

-- 2. Conversion date ---------------------------------------------------------------
alter table public.cases add column converted_at timestamptz;

create or replace function private.cases_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare v text; conv text[] := array['ACCEPTED','TRAVEL_PLANNED','IN_TREATMENT','DISCHARGED','FOLLOW_UP','CLOSED'];
begin
  if coalesce(current_setting('livya.workflow', true), '') <> 'on' then
    if new.stage is distinct from old.stage then
      raise exception 'Use the stage workflow to change a case stage' using errcode = '42501';
    end if;
    if new.case_no is distinct from old.case_no or new.patient_id is distinct from old.patient_id
       or new.center_id is distinct from old.center_id or new.converted_at is distinct from old.converted_at then
      raise exception 'Case number, patient, center and conversion date cannot be edited' using errcode = '42501';
    end if;
  end if;
  -- The quarter a case counts toward is the one in which it converted (first reached ACCEPTED or later).
  if new.stage = any(conv) and not (old.stage = any(conv)) then
    new.converted_at := now();
  elsif not (new.stage = any(conv)) then
    new.converted_at := null;
  end if;
  if new.hospital_id is distinct from old.hospital_id and new.hospital_id is not null then
    select name into v from public.hospitals where id = new.hospital_id;
    perform private.log_event(new.id, 'HOSPITAL', 'Referred to ' || coalesce(v, '?'));
  end if;
  if new.coordinator_id is distinct from old.coordinator_id and new.coordinator_id is not null then
    select name into v from public.profiles where id = new.coordinator_id;
    perform private.log_event(new.id, 'ASSIGNED', 'Coordinator assigned: ' || coalesce(v, '?'));
  end if;
  if new.referrer_id is distinct from old.referrer_id and new.referrer_id is not null then
    select name into v from public.referrers where id = new.referrer_id;
    perform private.log_event(new.id, 'REFERRAL', 'Referred by ' || coalesce(v, '?'));
  end if;
  return new;
end $$;

create or replace function private.hospital_quarter_volume(p_hospital bigint) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.cases c
   where c.hospital_id = p_hospital
     and c.stage in ('ACCEPTED','TRAVEL_PLANNED','IN_TREATMENT','DISCHARGED','FOLLOW_UP','CLOSED')
     and c.converted_at >= private.quarter_start()
     and c.converted_at < (private.quarter_start() + interval '3 months')
$$;

create index on public.cases (hospital_id, converted_at);

-- 3. People lookups ------------------------------------------------------------------
create or replace function public.people(p_ids bigint[]) returns table (id bigint, name text, role text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.role from public.profiles p
   where p.id = any(p_ids)
     and private.has_profile()
     and (
       private.is_super()
       or p.id = private.my_id()
       or (private.is_staff() and (
             p.center_id = private.my_center()
             or p.role in ('SUPER_ADMIN','HOSPITAL_USER')
             or exists (select 1 from public.patients x where x.id = p.patient_id and x.center_id = private.my_center())))
       or exists (select 1 from public.cases c where c.coordinator_id = p.id and private.case_visible(c.center_id, c.hospital_id, c.patient_id))
       or exists (select 1 from public.messages m where m.sender_id = p.id and private.can_see_case(m.case_id))
       or exists (select 1 from public.case_events e where e.actor_id = p.id and private.can_see_case(e.case_id))
       or exists (select 1 from public.documents d where d.uploaded_by = p.id and private.can_see_case(d.case_id))
       or exists (select 1 from public.concierge_requests r where r.assigned_agent_id = p.id and private.can_see_case(r.case_id))
     )
$$;
