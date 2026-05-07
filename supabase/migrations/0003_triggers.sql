-- updated_at maintenance + household bootstrap

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

do $$
declare t text;
begin
  for t in select unnest(array[
    'scenarios','accounts','income_sources','expense_categories',
    'monthly_overrides','one_time_events','monthly_notes'])
  loop
    execute format(
      'create trigger trg_%I_touch before update on %I
         for each row execute function public.touch_updated_at();', t, t);
  end loop;
end $$;

-- When a household is created, auto-add creator as owner and create a Default scenario.
create or replace function public.on_household_created()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into household_members (household_id, user_id, role)
    values (new.id, new.created_by, 'owner')
    on conflict do nothing;
  insert into scenarios (household_id, name, is_default)
    values (new.id, 'Default', true);
  return new;
end $$;

create trigger trg_household_bootstrap
  after insert on households
  for each row execute function public.on_household_created();

-- Convenience: get-or-create the current user's first household.
-- Returns the household_id. Idempotent.
create or replace function public.ensure_household()
returns uuid
language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  select hm.household_id into hid
    from household_members hm
   where hm.user_id = auth.uid()
   order by hm.created_at asc
   limit 1;

  if hid is null then
    insert into households (created_by) values (auth.uid())
      returning id into hid;
  end if;

  return hid;
end $$;

grant execute on function public.ensure_household() to authenticated;

-- Auto-clear is_primary_cash on other accounts when one is set true.
-- Avoids the unique-partial-index conflict when toggling primary between rows.
create or replace function public.enforce_single_primary_cash()
returns trigger language plpgsql as $$
begin
  if new.is_primary_cash then
    update accounts
       set is_primary_cash = false
     where household_id = new.household_id
       and id <> new.id
       and is_primary_cash = true;
  end if;
  return new;
end $$;

create trigger trg_accounts_single_primary
  before insert or update of is_primary_cash on accounts
  for each row execute function public.enforce_single_primary_cash();
