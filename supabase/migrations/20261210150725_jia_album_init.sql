create extension if not exists pgcrypto with schema extensions;

create table if not exists public.family_settings (
  id int primary key default 1 check (id = 1),
  baby_name text not null default '박지아',
  baby_birth date,
  feed_interval_min int not null default 180,
  password_hash text not null
);

create table if not exists public.invites (
  phone text primary key,
  role text not null default 'family' check (role in ('parent','family')),
  chon int not null default 99 check (chon in (0,1,2,3,4,5,6,99)),
  label text,
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  user_id uuid primary key references auth.users on delete cascade,
  phone text not null references public.invites(phone) on delete cascade,
  nickname text,
  role text not null default 'family',
  chon int not null default 99,
  joined_at timestamptz not null default now()
);
create index if not exists members_phone_idx on public.members(phone);

create table if not exists public.join_attempts (
  id bigint generated always as identity primary key,
  user_id uuid,
  at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  taken_on date not null default (now() at time zone 'Asia/Seoul')::date,
  caption text,
  max_chon int not null default 99 check (max_chon in (0,1,2,3,4,5,6,99)),
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists posts_taken_on_idx on public.posts(taken_on desc, created_at desc);

create table if not exists public.post_photos (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts on delete cascade,
  path text not null,
  width int, height int,
  sort int not null default 0
);
create index if not exists post_photos_post_idx on public.post_photos(post_id);
create index if not exists post_photos_path_idx on public.post_photos(path);

create table if not exists public.post_likes (
  post_id uuid not null references public.posts on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists post_comments_post_idx on public.post_comments(post_id);

create table if not exists public.baby_logs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('breast','formula','pumped','pump','diaper','sleep','bath','temp','med','note')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  left_sec int, right_sec int,
  amount_ml int,
  value numeric,
  detail text,
  memo text,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists baby_logs_started_idx on public.baby_logs(started_at desc);

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  body text not null check (char_length(body) between 1 and 1000),
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where user_id = auth.uid());
$$;

create or replace function public.is_parent() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where user_id = auth.uid() and role = 'parent');
$$;

create or replace function public.my_chon() returns int
language sql stable security definer set search_path = public as $$
  select chon from members where user_id = auth.uid();
$$;

create or replace function public.can_see_post(p_post uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_parent() or exists (select 1 from posts where id = p_post and max_chon >= coalesce(my_chon(), 1000));
$$;

create or replace function public.can_see_photo(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select is_parent() or exists (select 1 from post_photos ph join posts p on p.id = ph.post_id
                                where ph.path = p_path and p.max_chon >= coalesce(my_chon(), 1000));
$$;

create or replace function public.sync_member_from_invite() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update members set chon = new.chon, role = new.role where phone = new.phone;
  return new;
end $$;
drop trigger if exists invites_sync on public.invites;
create trigger invites_sync after update of chon, role on public.invites
  for each row execute function public.sync_member_from_invite();

create or replace function public.join_family(p_phone text, p_password text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid uuid := auth.uid();
  v_phone text := regexp_replace(coalesce(p_phone,''), '\D', '', 'g');
  v_hash text;
  v_inv invites%rowtype;
  v_nick text;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if (select count(*) from join_attempts where user_id = v_uid and at > now() - interval '10 minutes') >= 5 then
    raise exception 'too_many_attempts';
  end if;
  select password_hash into v_hash from family_settings where id = 1;
  if v_hash is null or crypt(coalesce(p_password,''), v_hash) <> v_hash then
    insert into join_attempts(user_id) values (v_uid);
    raise exception 'wrong_password';
  end if;
  select * into v_inv from invites where phone = v_phone;
  if not found then
    insert into join_attempts(user_id) values (v_uid);
    raise exception 'not_invited';
  end if;
  select nickname into v_nick from members
   where phone = v_phone and nickname is not null order by joined_at desc limit 1;
  insert into members(user_id, phone, role, chon, nickname)
  values (v_uid, v_phone, v_inv.role, v_inv.chon, v_nick)
  on conflict (user_id) do update set phone = excluded.phone, role = excluded.role, chon = excluded.chon,
       nickname = coalesce(members.nickname, excluded.nickname);
  return json_build_object('role', v_inv.role, 'chon', v_inv.chon, 'nickname', v_nick);
end $$;

create or replace function public.set_nickname(p_nickname text)
returns void language plpgsql security definer set search_path = public as $$
declare v_phone text;
begin
  if char_length(trim(coalesce(p_nickname,''))) not between 1 and 20 then raise exception 'bad_nickname'; end if;
  select phone into v_phone from members where user_id = auth.uid();
  if v_phone is null then raise exception 'not_member'; end if;
  update members set nickname = trim(p_nickname) where phone = v_phone;
end $$;

create or replace function public.get_family()
returns json language sql stable security definer set search_path = public as $$
  select case when is_member() then
    json_build_object('baby_name', baby_name, 'baby_birth', baby_birth, 'feed_interval_min', feed_interval_min)
  end from family_settings where id = 1;
$$;

create or replace function public.update_family(p_baby_name text, p_baby_birth date, p_feed_interval_min int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_parent() then raise exception 'forbidden'; end if;
  update family_settings set baby_name = coalesce(nullif(trim(p_baby_name),''), baby_name),
    baby_birth = p_baby_birth,
    feed_interval_min = greatest(30, least(600, coalesce(p_feed_interval_min, feed_interval_min)))
  where id = 1;
end $$;

create or replace function public.set_family_password(p_password text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_parent() then raise exception 'forbidden'; end if;
  if char_length(coalesce(p_password,'')) < 4 then raise exception 'too_short'; end if;
  update family_settings set password_hash = crypt(p_password, gen_salt('bf')) where id = 1;
end $$;

-- 내부 함수는 외부에서 직접 호출 못 하게
revoke execute on function public.sync_member_from_invite() from public, anon, authenticated;

alter table public.family_settings enable row level security;
alter table public.join_attempts enable row level security;
alter table public.invites enable row level security;
alter table public.members enable row level security;
alter table public.posts enable row level security;
alter table public.post_photos enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
alter table public.baby_logs enable row level security;
alter table public.messages enable row level security;

create policy invites_parent_all on public.invites for all using (is_parent()) with check (is_parent());
create policy members_select on public.members for select using (is_member());
create policy members_delete on public.members for delete using (is_parent());
create policy posts_select on public.posts for select using (is_member() and (is_parent() or max_chon >= my_chon()));
create policy posts_insert on public.posts for insert with check (is_parent() and created_by = auth.uid());
create policy posts_update on public.posts for update using (is_parent());
create policy posts_delete on public.posts for delete using (is_parent());
create policy photos_select on public.post_photos for select using (is_member() and can_see_post(post_id));
create policy photos_insert on public.post_photos for insert with check (is_parent());
create policy photos_delete on public.post_photos for delete using (is_parent());
create policy likes_select on public.post_likes for select using (can_see_post(post_id));
create policy likes_insert on public.post_likes for insert with check (can_see_post(post_id) and user_id = auth.uid());
create policy likes_delete on public.post_likes for delete using (user_id = auth.uid());
create policy comments_select on public.post_comments for select using (can_see_post(post_id));
create policy comments_insert on public.post_comments for insert with check (can_see_post(post_id) and created_by = auth.uid());
create policy comments_delete on public.post_comments for delete using (created_by = auth.uid() or is_parent());
create policy logs_select on public.baby_logs for select using (is_member());
create policy logs_insert on public.baby_logs for insert with check (is_parent());
create policy logs_update on public.baby_logs for update using (is_parent());
create policy logs_delete on public.baby_logs for delete using (is_parent());
create policy msg_select on public.messages for select using (is_member());
create policy msg_insert on public.messages for insert with check (is_member() and created_by = auth.uid());
create policy msg_delete on public.messages for delete using (created_by = auth.uid());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy photos_obj_select on storage.objects for select using (bucket_id = 'photos' and public.can_see_photo(name));
create policy photos_obj_insert on storage.objects for insert with check (bucket_id = 'photos' and public.is_parent());
create policy photos_obj_delete on storage.objects for delete using (bucket_id = 'photos' and public.is_parent());

alter publication supabase_realtime add table public.messages, public.posts, public.post_photos, public.post_likes,
  public.post_comments, public.baby_logs, public.members;

insert into public.family_settings (id, baby_name, baby_birth, feed_interval_min, password_hash)
values (1, '박지아', '2026-12-08', 180, extensions.crypt('박지아1208', extensions.gen_salt('bf')))
on conflict (id) do nothing;

insert into public.invites (phone, role, chon, label) values ('<PHONE>', 'parent', 0, '아빠')
on conflict (phone) do nothing;
