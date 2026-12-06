-- Undo 20261209_fine_waivers.sql. Run only on project wapnzuawqhekgkqpgphj.
-- Removes the waiver record (amount, date, who, reason) from every fine;
-- waived fines then look paid again, as before.
begin;
alter table public.fines drop constraint if exists fines_waived_amount_valid;
alter table public.fines
  drop column if exists waive_reason,
  drop column if exists waived_by,
  drop column if exists waived_at,
  drop column if exists waived_amount;
notify pgrst, 'reload schema';
commit;
