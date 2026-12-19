alter table public.messages
  add column if not exists reply_to bigint references public.messages(id) on delete set null,
  add column if not exists reply_text text,
  add column if not exists reply_uid uuid;
