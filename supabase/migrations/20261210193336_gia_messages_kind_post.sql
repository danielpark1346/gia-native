alter table public.messages drop constraint messages_kind_check;
alter table public.messages add constraint messages_kind_check check (kind = any (array['text','image','video','post']));
