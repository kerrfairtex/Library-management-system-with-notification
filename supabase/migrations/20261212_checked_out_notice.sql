-- TRAC Library: the check-out notice says "Book checked out", matching the
-- Check out page. NOT EXECUTED. Runs as one transaction. Safe to run again.
-- Run on project wapnzuawqhekgkqpgphj ONLY (check the project name in the
-- dashboard first). Apply after 20261207_plain_notice_wording.sql.
-- Undo: 20261212_checked_out_notice_down.sql.
--
-- What changes:
--   checkout_loan  notice title 'Book lent' -> 'Book checked out'
--   notifications  existing rows titled 'Book lent' -> 'Book checked out'
--
-- How: same as 20261207 — the live function is read with pg_get_functiondef,
-- the exact old text is swapped, and the function is re-created from that.
-- Nothing else in the function changes; owner and grants are kept.

begin;

-- SHARED PROJECT GUARD.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'notifications' and column_name = 'recipient_member_id'
  ) or not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'users' and column_name = 'auth_user_id'
  ) then
    raise exception 'Stopped, nothing changed: public.notifications / public.users do not look like TRAC tables (wrong project?).';
  end if;
end $$;

do $$
declare
  f record;
  v_def text;
  v_hits integer;
  v_found integer := 0;
  v_old constant text := $q$'Book lent'$q$;
  v_new constant text := $q$'Book checked out'$q$;
begin
  for f in
    select p.oid from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.proname = 'checkout_loan'
  loop
    v_found := v_found + 1;
    v_def := pg_get_functiondef(f.oid);
    v_hits := (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old);
    if v_hits = 1 then
      execute replace(v_def, v_old, v_new);
    elsif v_hits = 0 and position(v_new in v_def) > 0 then
      raise notice '%: already says Book checked out, skipped.', f.oid::regprocedure;
    elsif v_hits = 0 then
      raise notice '%: ''Book lent'' not found, left as is.', f.oid::regprocedure;
    else
      raise exception 'Stopped, nothing changed: ''Book lent'' appears % times in %.', v_hits, f.oid::regprocedure;
    end if;
  end loop;
  if v_found = 0 then
    raise exception 'Stopped, nothing changed: function public.checkout_loan does not exist (wrong project?).';
  end if;
end $$;

update public.notifications set title = 'Book checked out' where title = 'Book lent';

commit;

notify pgrst, 'reload schema';

-- Check afterwards (read-only): each row should say true.
--   select p.oid::regprocedure, pg_get_functiondef(p.oid) like '%Book checked out%' as updated
--     from pg_proc p
--    where p.pronamespace = 'public'::regnamespace and p.proname = 'checkout_loan';
