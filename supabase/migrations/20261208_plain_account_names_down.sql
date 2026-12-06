-- Undo 20261208_plain_account_names.sql is not possible exactly: the old
-- "Demo …" names were placeholders and are not kept. To put them back by
-- hand for the setup accounts, for example:
--   update public.users set name = 'Demo Admin' where email = 'admin@gmail.com';
-- Run only on project wapnzuawqhekgkqpgphj.
select 'Nothing to undo automatically: the placeholder names were not kept.' as note;
