-- Undo 20261211_book_covers.sql. NOT EXECUTED. Run on wapnzuawqhekgkqpgphj
-- ONLY. Drops books.cover_url (the saved picture links are lost). The
-- "book-covers" bucket is left in place: empty it in Storage first, then
-- delete it from the dashboard if you want it gone.

begin;

do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'users' and column_name = 'auth_user_id'
  ) then
    raise exception 'Stopped, nothing changed: this does not look like the TRAC project.';
  end if;
end $$;

alter table public.books drop column if exists cover_url;

commit;
