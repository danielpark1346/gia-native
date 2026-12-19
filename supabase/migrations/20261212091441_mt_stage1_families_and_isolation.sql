create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  name text,
  baby_name text not null default '아기',
  baby_gender text check (baby_gender in ('M','F')),
  baby_birth date,
  feed_interval_min integer not null default 180,
  emoji_set jsonb not null default '{}'::jsonb,
  invite_code text unique,
  password_hash text,
  last_feed_notified uuid,
  created_by uuid,
  created_at timestamptz not null default now()
);
alter table public.families enable row level security;

insert into public.families (id, name, baby_name, baby_birth, feed_interval_min, password_hash, last_feed_notified, invite_code)
select '00000000-0000-0000-0000-000000000001'::uuid,
       '지아네', fs.baby_name, fs.baby_birth, fs.feed_interval_min, fs.password_hash,
       (select last_feed_notified from public.push_config where id=1),
       upper(substr(md5(random()::text),1,6))
from public.family_settings fs where fs.id=1
on conflict (id) do nothing;

alter table public.members add column if not exists family_id uuid references public.families(id);
update public.members set family_id='00000000-0000-0000-0000-000000000001' where family_id is null;

create or replace function public.my_family()
returns uuid language sql stable security definer set search_path to 'public'
as $$ select family_id from public.members where user_id = auth.uid() $$;

do $$
declare t text;
  tables text[] := array['members','invites','posts','post_photos','post_likes','post_comments',
    'baby_logs','messages','push_subscriptions','chat_reads','message_reactions','chat_rooms',
    'chat_state','baby_events','family_room_out','baby_growth','post_votes','msg_votes','visit_log',
    'stories','story_views','story_likes','story_comments'];
begin
  foreach t in array tables loop
    execute format('alter table public.%I add column if not exists family_id uuid', t);
    execute format('update public.%I set family_id=%L where family_id is null', t, '00000000-0000-0000-0000-000000000001');
    execute format('alter table public.%I alter column family_id set default public.my_family()', t);
    execute format('alter table public.%I alter column family_id set not null', t);
    execute format('alter table public.%I add constraint %I foreign key (family_id) references public.families(id) on delete cascade', t, t||'_family_fk');
    execute format('drop policy if exists tenant_isolation on public.%I', t);
    execute format('create policy tenant_isolation on public.%I as restrictive for all to public using (family_id = public.my_family()) with check (family_id = public.my_family())', t);
    execute format('create index if not exists %I on public.%I (family_id)', 'idx_'||t||'_family', t);
  end loop;
end $$;
