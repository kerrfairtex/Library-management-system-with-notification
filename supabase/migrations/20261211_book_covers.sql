-- Book pictures (covers). NOT EXECUTED. Run it on project
-- wapnzuawqhekgkqpgphj ONLY (check the dashboard first), in the Supabase SQL
-- editor, then record it in docs/migrations-applied.md.
--
-- Why: librarians can now add a picture when they add or edit a book. The
-- picture file goes in the public Storage bucket "book-covers" and its web
-- address is saved in books.cover_url. Books without a picture still show the
-- Open Library cover (by ISBN) or a lettered placeholder.
--
-- Uploads go through the app's server with the service role key, so no
-- Storage policies are added: nobody can upload from the browser directly.
-- The bucket is public so anyone can SEE a cover, like the book list itself.
--
-- Adds one column (empty for every book) and one bucket. Safe to run more
-- than once.

begin;

-- SHARED PROJECT GUARD: this Supabase account also has a project with
-- look-alike tables. Stop before changing anything unless these are TRAC's.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'books' and column_name = 'available_copies'
  ) or not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'users' and column_name = 'auth_user_id'
  ) then
    raise exception 'Stopped, nothing changed: public.books / public.users do not look like TRAC tables (wrong project?).';
  end if;
end $$;

alter table public.books add column if not exists cover_url text;

-- Public read, 2 MB per file, pictures only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('book-covers', 'book-covers', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

commit;
