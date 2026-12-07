-- Undo 20261210_auto_overdue_fines.sql. NOT EXECUTED.
-- Run it on project wapnzuawqhekgkqpgphj ONLY (check the dashboard first).
--
-- Removes assess_overdue_fines() and the one-fine-per-loan index. Fines it
-- already charged are kept: they are real money owed or paid. The app keeps
-- working: it skips automatic fines when the function is missing.

begin;

do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'fines' and column_name = 'amount_outstanding'
  ) or not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'users' and column_name = 'password_hash'
  ) then
    raise exception 'Stopped, nothing changed: public.fines / users do not look like TRAC tables (wrong project?).';
  end if;
end $$;

drop function if exists public.assess_overdue_fines(uuid);
drop index if exists public.fines_one_overdue_per_loan;

commit;

notify pgrst, 'reload schema';
