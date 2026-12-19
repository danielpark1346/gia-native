alter table public.messages add column if not exists post_id uuid references public.posts(id) on delete set null;
