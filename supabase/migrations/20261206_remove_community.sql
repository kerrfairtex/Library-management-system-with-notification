-- Remove the "community" account type. NOT EXECUTED: run it in the Supabase
-- SQL editor on the TRAC project when ready, then record it in
-- docs/migrations-applied.md.
--
-- Why: the school allows only its own students and staff to borrow books.
-- Outsiders (community members) can no longer have accounts.
--
-- Safe by design: if any account or member is still "community", the script
-- stops and changes nothing. Change those people to another type (or remove
-- them) in the app first, then run it again.
--
-- Find them with:
--   select id, name, email from public.users   where role = 'community';
--   select id, name, email from public.members where member_type = 'community';

begin;

do $$
declare
  v_users   integer;
  v_members integer;
begin
  select count(*) into v_users   from public.users   where role = 'community';
  select count(*) into v_members from public.members where member_type = 'community';
  if v_users > 0 or v_members > 0 then
    raise exception
      'Stopped: % user account(s) and % member(s) are still "community". Change or remove them first.',
      v_users, v_members;
  end if;
end $$;

-- The borrowing rule for community members has no one left to apply to.
delete from public.circulation_rules where member_type = 'community';

alter table public.users drop constraint if exists users_role_check;
alter table public.users add constraint users_role_check
  check (role in ('student', 'faculty', 'teacher', 'librarian', 'admin'));

alter table public.members drop constraint if exists members_member_type_check;
alter table public.members add constraint members_member_type_check
  check (member_type in ('student', 'faculty', 'teacher', 'staff'));

alter table public.circulation_rules drop constraint if exists circulation_rules_member_type_check;
alter table public.circulation_rules add constraint circulation_rules_member_type_check
  check (member_type in ('student', 'faculty', 'teacher', 'staff'));

commit;

notify pgrst, 'reload schema';
