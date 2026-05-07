-- Row Level Security
create or replace function public.is_household_member(h uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from household_members
    where household_id = h and user_id = auth.uid()
  );
$$;

alter table households          enable row level security;
alter table household_members   enable row level security;
alter table scenarios           enable row level security;
alter table accounts            enable row level security;
alter table income_sources      enable row level security;
alter table expense_categories  enable row level security;
alter table monthly_overrides   enable row level security;
alter table one_time_events     enable row level security;
alter table monthly_notes       enable row level security;

-- households
create policy hh_select on households for select
  using (is_household_member(id));
create policy hh_insert on households for insert
  with check (created_by = auth.uid());
create policy hh_update on households for update
  using (is_household_member(id));

-- household_members: any user can insert themselves into a household they're being added to;
-- members can read and remove rows for their household.
create policy hm_select on household_members for select
  using (is_household_member(household_id));
create policy hm_insert on household_members for insert
  with check (user_id = auth.uid() or is_household_member(household_id));
create policy hm_delete on household_members for delete
  using (is_household_member(household_id));

-- Per-household tables: full CRUD for members
do $$
declare t text;
begin
  for t in select unnest(array[
    'scenarios','accounts','income_sources','expense_categories',
    'monthly_overrides','one_time_events','monthly_notes'])
  loop
    execute format($f$
      create policy %I_select on %I for select using (is_household_member(household_id));
      create policy %I_insert on %I for insert with check (is_household_member(household_id));
      create policy %I_update on %I for update using (is_household_member(household_id));
      create policy %I_delete on %I for delete using (is_household_member(household_id));
    $f$, t,t, t,t, t,t, t,t);
  end loop;
end $$;
