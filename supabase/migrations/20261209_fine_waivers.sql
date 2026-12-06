-- Record waived fines as waivers, not payments. NOT EXECUTED. Run it on
-- project wapnzuawqhekgkqpgphj ONLY (check the dashboard first), in the
-- Supabase SQL editor, then record it in docs/migrations-applied.md.
--
-- Why: "Waive" used to save a fine exactly like "Mark paid" (nothing owed,
-- with a paid date). Waived fines showed as "Paid" and the desk dashboard
-- counted them in "collected today". These columns record how much was
-- waived, when, by whom and why, so waived money is never counted as
-- collected.
--
-- Adds four columns to public.fines. Changes no existing rows: fines waived
-- before this still look paid (the old data can't tell them apart).
-- Safe to run more than once.

begin;

-- SHARED PROJECT GUARD: this Supabase account also has a project with
-- look-alike tables. Stop before changing anything unless these are TRAC's.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'fines' and column_name = 'amount_outstanding'
  ) or not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'users' and column_name = 'auth_user_id'
  ) then
    raise exception 'Stopped, nothing changed: public.fines / public.users do not look like TRAC tables (wrong project?).';
  end if;
end $$;

alter table public.fines
  add column if not exists waived_amount numeric(10, 2) not null default 0,
  add column if not exists waived_at timestamptz,
  add column if not exists waived_by uuid references public.users (id) on delete set null,
  add column if not exists waive_reason text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'fines_waived_amount_valid') then
    alter table public.fines
      add constraint fines_waived_amount_valid
      check (waived_amount >= 0 and waived_amount <= amount);
  end if;
end $$;

-- Let the API see the new columns straight away.
notify pgrst, 'reload schema';

commit;
