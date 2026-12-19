-- 가족별 비공개 실시간 채널 'fam:<가족id>' (접속중 표시·입력중 알림)
-- 그 가족 회원만 듣고(select) 보낼 수(insert) 있음. 다른 주제(topic)는 이 규칙으로 열리지 않음.

create or replace function public.rt_fam_member(p_topic text)
returns boolean language sql stable security definer set search_path = public as $$
  select p_topic ~ '^fam:[0-9a-f-]{36}$'
     and exists (select 1 from members m
                 where m.user_id = auth.uid() and m.family_id = substr(p_topic, 5)::uuid);
$$;
revoke all on function public.rt_fam_member(text) from public, anon;
grant execute on function public.rt_fam_member(text) to authenticated;

drop policy if exists fam_rt_read on realtime.messages;
create policy fam_rt_read on realtime.messages for select to authenticated
  using ( (select public.rt_fam_member(realtime.topic())) and extension in ('presence', 'broadcast') );

drop policy if exists fam_rt_write on realtime.messages;
create policy fam_rt_write on realtime.messages for insert to authenticated
  with check ( (select public.rt_fam_member(realtime.topic())) and extension in ('presence', 'broadcast') );
