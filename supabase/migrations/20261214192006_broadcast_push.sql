-- 소식/이벤트 수신 동의 컬럼(옵트인·기본 on, 끌 수 있음)
alter table public.push_subscriptions add column if not exists notify_news boolean default true;

-- 공지 발송 기록
create table if not exists public.broadcasts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text,
  url text,
  created_by uuid,
  created_at timestamptz default now()
);
alter table public.broadcasts enable row level security;

-- 관리자: 지아 아빠(운영자) 번호. 필요시 여기에 번호 추가.
create or replace function public.is_broadcast_admin() returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from members where user_id = auth.uid() and phone in ('<PHONE>'));
$$;

-- 공지 발송: 관리자만. 기록 저장 후 notify 엣지함수 호출(pg_net)
create or replace function public.send_broadcast(p_title text, p_body text, p_url text default './')
returns json language plpgsql security definer set search_path to 'public','extensions' as $$
declare v_cfg record; v_id uuid; v_url text;
begin
  if not public.is_broadcast_admin() then raise exception 'not_admin'; end if;
  if coalesce(trim(p_title),'') = '' then raise exception 'need_title'; end if;
  insert into broadcasts(title, body, url, created_by) values (left(p_title,80), left(coalesce(p_body,''),300), coalesce(p_url,'./'), auth.uid()) returning id into v_id;
  select * into v_cfg from push_config where id = 1;
  v_url := 'https://nisdhfbrswznycpozprl.supabase.co/functions/v1/notify';
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type','application/json','x-push-secret', v_cfg.hook_secret),
    body := jsonb_build_object('table','broadcasts','record', jsonb_build_object('id', v_id, 'title', left(p_title,80), 'body', left(coalesce(p_body,''),300), 'url', coalesce(p_url,'./')))
  );
  return json_build_object('ok', true, 'id', v_id);
end $$;

grant execute on function public.is_broadcast_admin() to authenticated, anon;
grant execute on function public.send_broadcast(text,text,text) to authenticated, anon;
