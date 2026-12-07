-- TRAC Library: charge the late loans from before fines were automatic.
-- NOT EXECUTED. Run on project wapnzuawqhekgkqpgphj ONLY (check the
-- dashboard first), AFTER migrations/20261210_auto_overdue_fines.sql.
--
-- STEP 1 is read-only: run it alone and check the list. STEP 2 charges.
-- Each late loan that has no overdue fine yet gets one, worked out exactly
-- as the app will from now on: Philippine calendar days late (up to the
-- return date for books already back, up to today for books still out)
-- times the borrower type's fine_per_day. ₱0 rates are skipped.
-- Safe to run more than once: a loan that already has a fine is skipped.

-- ── STEP 1: preview (changes nothing) ─────────────────────────────────────
select m.name as borrower,
       m.member_type,
       b.title,
       l.due_at::date as due,
       coalesce(l.returned_at::date::text, 'still out') as returned,
       (coalesce(l.returned_at, now()) at time zone 'Asia/Manila')::date
         - (l.due_at at time zone 'Asia/Manila')::date as days_late,
       coalesce(cr.fine_per_day, 0) as per_day,
       ((coalesce(l.returned_at, now()) at time zone 'Asia/Manila')::date
         - (l.due_at at time zone 'Asia/Manila')::date) * coalesce(cr.fine_per_day, 0) as fine
  from public.loans l
  join public.members m on m.id = l.member_id
  left join public.books b on b.id = l.book_id
  left join public.circulation_rules cr on cr.member_type = m.member_type
 where (coalesce(l.returned_at, now()) at time zone 'Asia/Manila')::date
       > (l.due_at at time zone 'Asia/Manila')::date
   and coalesce(cr.fine_per_day, 0) > 0
   and not exists (
     select 1 from public.fines f where f.loan_id = l.id and f.type = 'overdue'
   )
 order by fine desc;

-- ── STEP 2: charge them (run after checking STEP 1) ───────────────────────
-- begin;
--
-- select sum(a.fines_created) as fines_created
--   from public.loans l
--   cross join lateral public.assess_overdue_fines(l.id) a
--  where (coalesce(l.returned_at, now()) at time zone 'Asia/Manila')::date
--        > (l.due_at at time zone 'Asia/Manila')::date
--    and not exists (
--      select 1 from public.fines f where f.loan_id = l.id and f.type = 'overdue'
--    );
--
-- commit;
