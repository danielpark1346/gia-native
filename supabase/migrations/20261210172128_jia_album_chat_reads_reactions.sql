-- 읽음 표시: 각자 마지막으로 읽은 메시지
create table if not exists public.chat_reads (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  last_read_id bigint not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.chat_reads enable row level security;
create policy reads_select on public.chat_reads for select using (is_member());
create policy reads_insert on public.chat_reads for insert with check (is_member() and user_id = auth.uid());
create policy reads_update on public.chat_reads for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 메시지 반응 (1인 1개, 바꾸면 덮어씀)
create table if not exists public.message_reactions (
  message_id bigint not null references public.messages on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
alter table public.message_reactions enable row level security;
create policy react_select on public.message_reactions for select using (is_member());
create policy react_insert on public.message_reactions for insert with check (is_member() and user_id = auth.uid());
create policy react_update on public.message_reactions for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy react_delete on public.message_reactions for delete using (user_id = auth.uid());

grant select, insert, update, delete on public.chat_reads, public.message_reactions to authenticated;
grant all on public.chat_reads, public.message_reactions to service_role;
alter publication supabase_realtime add table public.chat_reads, public.message_reactions;
