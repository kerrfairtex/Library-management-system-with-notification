-- TRAC Library: charge overdue fines automatically. NOT EXECUTED.
-- Run it on project wapnzuawqhekgkqpgphj ONLY (check the dashboard first),
-- in the Supabase SQL editor, then record it in docs/migrations-applied.md.
-- Undo: 20261210_auto_overdue_fines_down.sql.
--
-- Why: nothing ever created a fine. Late books were returned free and the
-- dashboard's "Fines outstanding" stayed at ₱0, because fines only existed
-- when staff typed one in by hand.
--
-- Adds assess_overdue_fines(p_loan_id):
--   * with a loan id (called by the app right after a return): charges that
--     loan, counting days late up to the day it came back;
--   * with no argument (called by the nightly job): charges or tops up every
--     book still out past its due date, counting days late up to today.
-- Days late are Philippine calendar days (returned on the due date = free).
-- The rate is circulation_rules.fine_per_day for the borrower's type; a
-- rate of ₱0 (faculty, teacher) charges nothing.
--
-- One overdue fine per loan (enforced by a unique index). The amount only
-- grows: money already paid stays paid and the new days are added to what
-- is owed. A fine staff have waived is left alone from then on.
--
-- Changes no existing rows. Safe to run more than once.

begin;

-- SHARED PROJECT GUARD: this Supabase account also has a project with
-- look-alike tables. Stop before changing anything unless these are TRAC's.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'fines' and column_name = 'waived_at'
  ) or not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'users' and column_name = 'password_hash'
  ) or not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'circulation_rules' and column_name = 'fine_per_day'
  ) then
    raise exception 'Stopped, nothing changed: public.fines / users / circulation_rules do not look like TRAC tables (wrong project, or 20261209_fine_waivers.sql not run yet).';
  end if;
end $$;

-- One automatic overdue fine per loan, so a return and the nightly job
-- running at the same moment can't charge twice.
create unique index if not exists fines_one_overdue_per_loan
  on public.fines (loan_id)
  where type = 'overdue' and loan_id is not null;

create or replace function public.assess_overdue_fines(p_loan_id uuid default null)
returns table(loans_checked integer, fines_created integer, fines_updated integer)
language plpgsql
set search_path = public
as $$
declare
  v_loan record;
  v_fine fines%rowtype;
  v_days integer;
  v_amount numeric(10, 2);
  v_description text;
  v_checked integer := 0;
  v_created integer := 0;
  v_updated integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('trac_fine_assess'));

  for v_loan in
    select l.id, l.member_id, l.due_at, l.returned_at, b.title,
           coalesce(cr.fine_per_day, 0) as rate
      from loans l
      join members m on m.id = l.member_id
      left join books b on b.id = l.book_id
      left join circulation_rules cr on cr.member_type = m.member_type
     where (p_loan_id is not null and l.id = p_loan_id)
        or (p_loan_id is null and l.status <> 'returned' and l.returned_at is null and l.due_at < now())
  loop
    v_checked := v_checked + 1;
    v_days := (coalesce(v_loan.returned_at, now()) at time zone 'Asia/Manila')::date
            - (v_loan.due_at at time zone 'Asia/Manila')::date;
    continue when v_days <= 0;

    v_amount := round(v_days * v_loan.rate, 2);
    v_description := 'Overdue: "' || coalesce(v_loan.title, 'Unknown book') || '", '
      || v_days || ' day' || case when v_days = 1 then '' else 's' end
      || ' late at ₱' || to_char(v_loan.rate, 'FM999990.00') || ' a day';

    select * into v_fine
      from fines
     where loan_id = v_loan.id and type = 'overdue'
     for update;

    if not found then
      continue when v_amount <= 0;
      insert into fines (member_id, loan_id, type, amount, amount_outstanding, description, issued_by, created_at, paid_at)
      values (v_loan.member_id, v_loan.id, 'overdue', v_amount, v_amount, v_description, null, now(), null)
      on conflict do nothing;
      if found then
        v_created := v_created + 1;
      end if;
    elsif v_fine.waived_at is null and v_amount > v_fine.amount then
      update fines
         set amount = v_amount,
             amount_outstanding = v_fine.amount_outstanding + (v_amount - v_fine.amount),
             paid_at = null,
             description = v_description
       where id = v_fine.id;
      v_updated := v_updated + 1;
    end if;
  end loop;

  loans_checked := v_checked;
  fines_created := v_created;
  fines_updated := v_updated;
  return next;
end;
$$;

revoke execute on function public.assess_overdue_fines(uuid) from public, anon, authenticated;
grant execute on function public.assess_overdue_fines(uuid) to service_role;

commit;

notify pgrst, 'reload schema';
