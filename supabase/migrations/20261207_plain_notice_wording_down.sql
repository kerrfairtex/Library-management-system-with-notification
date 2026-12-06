-- Undo 20261207_plain_notice_wording.sql. NOT EXECUTED.
-- Run on project wapnzuawqhekgkqpgphj ONLY (check the dashboard first).
-- Puts the old notice wording back, using the same text-only swap: each live
-- function is read, the new text is swapped back to the old, nothing else
-- changes. No table rows are touched.

begin;

-- SHARED PROJECT GUARD: every table these functions use must carry TRAC's own
-- columns, or the script stops before changing anything.
do $$
declare
  r record;
  v_missing text := '';
begin
  for r in
    select * from (values
      ('users',         array['password_hash', 'role', 'status', 'auth_user_id']),
      ('members',       array['member_type', 'user_id', 'active']),
      ('books',         array['isbn', 'total_copies', 'available_copies']),
      ('loans',         array['book_id', 'member_id', 'due_at', 'returned_at', 'renewals_count']),
      ('holds',         array['book_id', 'member_id', 'kind', 'priority', 'suspended_at']),
      ('notifications', array['audience', 'recipient_member_id', 'related_id'])
    ) as t(tbl, cols)
  loop
    if to_regclass(format('public.%I', r.tbl)) is null
       or exists (
         select 1 from unnest(r.cols) c
          where not exists (
            select 1 from information_schema.columns ic
             where ic.table_schema = 'public' and ic.table_name = r.tbl and ic.column_name = c
          )
       ) then
      v_missing := v_missing || ' ' || r.tbl;
    end if;
  end loop;
  if v_missing <> '' then
    raise exception 'Stopped, nothing changed: public.% do not look like TRAC tables (wrong project?).', v_missing;
  end if;
end $$;

do $$
declare
  r record;
  f record;
  v_def text;
  v_hits integer;
  v_found integer;
begin
  for r in
    select * from (values
      (1, 'trap_holds',          $q$'Your hold is ready'$q$,
                                 $q$'Your reserved book is ready'$q$),
      (2, 'sweep_loan_statuses', $q$'Overdue loan'$q$,
                                 $q$'Overdue book'$q$),
      (3, 'sweep_loan_statuses', $q$'). Renew it from My loans or return it to the library desk.'$q$,
                                 $q$'). Extend it from My borrowed books or return it to the library desk.'$q$),
      (4, 'renew_loan',          $q$'Loan renewed'$q$,
                                 $q$'Due date extended'$q$),
      (5, 'checkout_loan',       $q$'Book checked out'$q$,
                                 $q$'Book lent'$q$),
      (6, 'checkout_loan',       $q$' checked out "'$q$,
                                 $q$' borrowed "'$q$)
    ) as t(n, fn, new_text, old_text)
    order by n
  loop
    v_found := 0;
    -- Every overload (checkout_loan may exist with 3 and 4 arguments).
    for f in
      select p.oid from pg_proc p
       where p.pronamespace = 'public'::regnamespace and p.proname = r.fn
    loop
      v_found := v_found + 1;
      v_def := pg_get_functiondef(f.oid);
      v_hits := (length(v_def) - length(replace(v_def, r.old_text, ''))) / length(r.old_text);
      if v_hits = 1 then
        execute replace(v_def, r.old_text, r.new_text);
      elsif v_hits = 0 and position(r.new_text in v_def) > 0 then
        raise notice '%: already updated (%), skipped.', f.oid::regprocedure, r.new_text;
      elsif v_hits = 0 then
        raise notice '%: old text % not found, left as is.', f.oid::regprocedure, r.old_text;
      else
        raise exception 'Stopped, nothing changed: % appears % times in %.', r.old_text, v_hits, f.oid::regprocedure;
      end if;
    end loop;
    if v_found = 0 then
      raise exception 'Stopped, nothing changed: function public.% does not exist (wrong project, or an earlier migration is missing).', r.fn;
    end if;
  end loop;
end $$;

commit;

notify pgrst, 'reload schema';
