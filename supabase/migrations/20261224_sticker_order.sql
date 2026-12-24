-- 스티커 묶음 순서: 사람마다 따로. 묶음 번호('base' = 기본)를 차례대로 담음
create table if not exists public.sticker_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  pack_order text[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.sticker_prefs enable row level security;
-- 보기(p_order 없이) / 저장
create or replace function public.sticker_order(p_order text[] default null) returns text[]
language plpgsql security definer set search_path = public, pg_temp as $$
declare r text[];
begin
  if auth.uid() is null then return null; end if;
  if p_order is not null then
    if cardinality(p_order) > 200 or exists (select 1 from unnest(p_order) x where x is null or length(x) > 40) then raise exception 'bad'; end if;
    insert into sticker_prefs (user_id, pack_order) values (auth.uid(), p_order)
      on conflict (user_id) do update set pack_order = excluded.pack_order, updated_at = now();
  end if;
  select pack_order into r from sticker_prefs where user_id = auth.uid();
  return coalesce(r, '{}');
end $$;
revoke all on function public.sticker_order(text[]) from public, anon;
grant execute on function public.sticker_order(text[]) to authenticated;
