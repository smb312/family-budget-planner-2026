-- Family Budget Planner — initial schema
create extension if not exists "pgcrypto";

create table households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'My Household',
  created_by  uuid not null references auth.users(id) on delete restrict,
  created_at  timestamptz not null default now()
);

create table household_members (
  household_id uuid not null references households(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  role         text not null default 'owner' check (role in ('owner','editor')),
  created_at   timestamptz not null default now(),
  primary key (household_id, user_id)
);

create table scenarios (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name         text not null,
  is_default   boolean not null default false,
  cloned_from  uuid references scenarios(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (household_id, name)
);
create unique index one_default_per_household
  on scenarios(household_id) where is_default;

create table accounts (
  id                      uuid primary key default gen_random_uuid(),
  household_id            uuid not null references households(id) on delete cascade,
  name                    text not null,
  type                    text not null check (type in
                            ('checking','savings','retirement','brokerage','hsa','other')),
  tax_treatment           text not null default 'taxable'
                            check (tax_treatment in ('taxable','tax_deferred','tax_free')),
  current_balance         numeric(14,2) not null default 0,
  expected_annual_return  numeric(6,4) not null default 0,
  accepts_contributions   boolean not null default false,
  is_primary_cash         boolean not null default false,
  display_order           int not null default 0,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create unique index one_primary_cash_per_household
  on accounts(household_id) where is_primary_cash;

create table income_sources (
  id                              uuid primary key default gen_random_uuid(),
  household_id                    uuid not null references households(id) on delete cascade,
  scenario_id                     uuid not null references scenarios(id) on delete cascade,
  name                            text not null,
  monthly_amount                  numeric(14,2) not null default 0,
  start_month                     date not null,
  end_month                       date,
  annual_growth_pct               numeric(6,4) not null default 0,
  retirement_contribution_amount  numeric(14,2) not null default 0,
  employer_match_amount           numeric(14,2) not null default 0,
  retirement_account_id           uuid references accounts(id) on delete set null,
  deposit_account_id              uuid references accounts(id) on delete set null,
  created_at                      timestamptz not null default now(),
  updated_at                      timestamptz not null default now(),
  check (start_month = date_trunc('month', start_month)),
  check (end_month is null or end_month = date_trunc('month', end_month))
);

create table expense_categories (
  id               uuid primary key default gen_random_uuid(),
  household_id     uuid not null references households(id) on delete cascade,
  scenario_id      uuid not null references scenarios(id) on delete cascade,
  name             text not null,
  group_label      text not null default 'Other',
  monthly_amount   numeric(14,2) not null default 0,
  start_month      date not null,
  end_month        date,
  debit_account_id uuid references accounts(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (start_month = date_trunc('month', start_month)),
  check (end_month is null or end_month = date_trunc('month', end_month))
);

create table monthly_overrides (
  id              uuid primary key default gen_random_uuid(),
  household_id    uuid not null references households(id) on delete cascade,
  scenario_id     uuid not null references scenarios(id) on delete cascade,
  target_type     text not null check (target_type in ('income','expense')),
  target_id       uuid not null,
  month           date not null,
  override_amount numeric(14,2) not null,
  note            text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (scenario_id, target_type, target_id, month),
  check (month = date_trunc('month', month))
);

create table one_time_events (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  scenario_id  uuid not null references scenarios(id) on delete cascade,
  name         text not null,
  kind         text not null check (kind in ('income','expense')),
  amount       numeric(14,2) not null,
  month        date not null,
  account_id   uuid references accounts(id) on delete set null,
  note         text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (month = date_trunc('month', month))
);

create table monthly_notes (
  household_id uuid not null references households(id) on delete cascade,
  scenario_id  uuid not null references scenarios(id) on delete cascade,
  month        date not null,
  note         text not null default '',
  updated_at   timestamptz not null default now(),
  primary key (scenario_id, month),
  check (month = date_trunc('month', month))
);

create index on income_sources       (scenario_id);
create index on expense_categories   (scenario_id);
create index on monthly_overrides    (scenario_id, month);
create index on one_time_events      (scenario_id, month);
create index on accounts             (household_id);
