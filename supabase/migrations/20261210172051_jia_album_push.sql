create extension if not exists pg_net with schema extensions;

create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  p256dh text not null, auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subs_user_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
create policy push_own_select on public.push_subscriptions for select using (user_id = auth.uid());
create policy push_own_insert on public.push_subscriptions for insert with check (user_id = auth.uid() and is_member());
create policy push_own_update on public.push_subscriptions for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy push_own_delete on public.push_subscriptions for delete using (user_id = auth.uid());
grant select, insert, update, delete on public.push_subscriptions to authenticated;

create table if not exists public.push_config (
  id int primary key default 1 check (id = 1),
  vapid_public text not null, vapid_private text not null, contact text not null, hook_secret text not null
);
alter table public.push_config enable row level security;
revoke all on public.push_config from anon, authenticated;
insert into public.push_config values (1, 'BDeGadkhm587baex4vs8JORBE9keKFiwt4w9mu5Ixx9dqLqO3T_4pFuf8SW_SOrxFjRWyX1S4Dk08Fhh5r8XF9c', 'ZcIV_sgM73FzmvlVt_G0DGXVy-rEWN-SPn_7QUHO3ek', 'mailto:sangbinpark1994@gmail.com', '66e916723962615cc322f75c5cecdfc7247514f13596971c')
on conflict (id) do update set vapid_public = excluded.vapid_public, vapid_private = excluded.vapid_private, hook_secret = excluded.hook_secret;

grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

create or replace function public.push_notify() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare v_secret text;
begin
  select hook_secret into v_secret from push_config where id = 1;
  if v_secret is null then return new; end if;
  perform net.http_post(
    url := 'https://nisdhfbrswznycpozprl.supabase.co/functions/v1/notify',
    body := jsonb_build_object('table', TG_TABLE_NAME, 'record', to_jsonb(new)),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    timeout_milliseconds := 10000);
  return new;
exception when others then return new;
end $$;
revoke execute on function public.push_notify() from public, anon, authenticated;

drop trigger if exists push_on_message on public.messages;
create trigger push_on_message after insert on public.messages for each row execute function public.push_notify();
drop trigger if exists push_on_post on public.posts;
create trigger push_on_post after insert on public.posts for each row execute function public.push_notify();
drop trigger if exists push_on_comment on public.post_comments;
create trigger push_on_comment after insert on public.post_comments for each row execute function public.push_notify();
