-- Undo 20261206_remove_community.sql. NOT EXECUTED.
-- Allows the "community" type again and restores its default borrowing rule.

begin;

alter table public.users drop constraint if exists users_role_check;
alter table public.users add constraint users_role_check
  check (role in ('student', 'faculty', 'teacher', 'community', 'librarian', 'admin'));

alter table public.members drop constraint if exists members_member_type_check;
alter table public.members add constraint members_member_type_check
  check (member_type in ('student', 'faculty', 'teacher', 'community', 'staff'));

alter table public.circulation_rules drop constraint if exists circulation_rules_member_type_check;
alter table public.circulation_rules add constraint circulation_rules_member_type_check
  check (member_type in ('student', 'faculty', 'teacher', 'staff', 'community'));

insert into public.circulation_rules (member_type, loan_days, renewal_days, max_renewals, max_loans, fine_per_day)
values ('community', 14, 7, 1, 2, 1.00)
on conflict do nothing;

commit;

notify pgrst, 'reload schema';
