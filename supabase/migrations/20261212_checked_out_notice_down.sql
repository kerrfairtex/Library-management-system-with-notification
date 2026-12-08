-- Undo 20261212_checked_out_notice.sql: the check-out notice goes back to
-- 'Book lent'. NOT EXECUTED. Run on wapnzuawqhekgkqpgphj ONLY.

begin;

do $$
declare
  f record;
  v_def text;
  v_old constant text := $q$'Book checked out'$q$;
  v_new constant text := $q$'Book lent'$q$;
begin
  for f in
    select p.oid from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.proname = 'checkout_loan'
  loop
    v_def := pg_get_functiondef(f.oid);
    if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) = 1 then
      execute replace(v_def, v_old, v_new);
    end if;
  end loop;
end $$;

update public.notifications set title = 'Book lent' where title = 'Book checked out';

commit;

notify pgrst, 'reload schema';
