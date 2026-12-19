alter table public.messages
  add column if not exists file_name text,
  add column if not exists file_size bigint;
