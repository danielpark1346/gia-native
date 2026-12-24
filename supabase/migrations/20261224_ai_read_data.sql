-- 나모가 일정·기록을 읽고 답하기: 자유 대화와 따로 받는 선택 동의(data). 자유 대화를 끄면 같이 꺼짐
alter table public.ai_consents add column if not exists data boolean not null default false, add column if not exists data_at timestamptz;
create or replace function public.ai_consent_data(p_on boolean) returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
begin
  if auth.uid() is null or p_on is null then return null; end if;
  update ai_consents set data = p_on, data_at = now(), updated_at = now() where user_id = auth.uid() and chat;
  return ai_consent();
end $function$;
revoke all on function public.ai_consent_data(boolean) from public, anon;
grant execute on function public.ai_consent_data(boolean) to authenticated;
do $do$ declare s text; t text; begin
  s := pg_get_functiondef('public.ai_consent(boolean)'::regprocedure);
  t := replace(s, 'do update set chat = p_on,', 'do update set chat = p_on, data = ai_consents.data and p_on,');
  t := replace(t, '''at'', r.on_at)', '''at'', r.on_at, ''data'', coalesce(r.chat and r.data, false), ''dataAsked'', r.data_at is not null)');
  if position('data = ai_consents.data and p_on' in t) = 0 or position('dataAsked' in t) = 0 then raise exception 'ai_consent: 바꿀 곳을 못 찾음'; end if; execute t;
  -- 최근 대화: 내용 읽기에 동의한 사람은 3시간, 아니면 처음 안내한 대로 30분
  s := pg_get_functiondef('public.ai_chat_begin'::regproc);
  t := replace(s, 'created_at > now() - interval ''3 hours''', 'created_at > now() - case when exists (select 1 from ai_consents k where k.user_id = p_user and k.data) then interval ''3 hours'' else interval ''30 minutes'' end');
  t := replace(t, 'jsonb_build_object(''ok'', true,', 'jsonb_build_object(''ok'', true, ''data'', exists (select 1 from ai_consents k where k.user_id = p_user and k.chat and k.data), ''baby'', b.id,');
  if position('''baby'', b.id' in t) = 0 or position('30 minutes' in t) = 0 then raise exception 'ai_chat_begin: 바꿀 곳을 못 찾음'; end if; execute t;
end $do$;
