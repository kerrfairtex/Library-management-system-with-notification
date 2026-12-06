-- Rename "Demo …" accounts to their role. NOT EXECUTED. Run it on project
-- wapnzuawqhekgkqpgphj ONLY (check the dashboard first), in the Supabase SQL
-- editor, then record it in docs/migrations-applied.md.
--
-- Why: the old setup scripts named the first accounts "Demo Admin",
-- "Demo Librarian" and "Demo Student", so screens said "Good morning, Demo".
-- After this, an admin is called "Admin", a librarian "Librarian", and so on.
-- (The app already shows them that way; this makes the saved names match.)
--
-- Only names that start with the word "Demo" change. Emails, passwords,
-- roles and everything else stay as they are. Safe to run more than once.
--
-- See what will change first:
--   select id, name, role from public.users where name ~* '^\s*demo\M';
--   select id, name, member_type from public.members where name ~* '^\s*demo\M';

begin;

-- SHARED PROJECT GUARD: this Supabase account also has a project with
-- look-alike tables. Stop before changing anything unless these are TRAC's.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'users' and column_name = 'auth_user_id'
  ) or not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'members' and column_name = 'member_type'
  ) then
    raise exception 'Stopped, nothing changed: public.users / public.members do not look like TRAC tables (wrong project?).';
  end if;
end $$;

update public.users
   set name = case role
       when 'admin' then 'Admin'
       when 'librarian' then 'Librarian'
       when 'student' then 'Student'
       when 'faculty' then 'Faculty'
       when 'teacher' then 'Teacher'
       else initcap(role)
     end
 where name ~* '^\s*demo\M';

update public.members
   set name = case member_type
       when 'student' then 'Student'
       when 'faculty' then 'Faculty'
       when 'teacher' then 'Teacher'
       when 'staff' then 'Staff'
       else initcap(member_type)
     end
 where name ~* '^\s*demo\M';

commit;
