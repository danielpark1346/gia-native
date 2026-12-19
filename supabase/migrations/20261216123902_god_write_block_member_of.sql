-- 쓰기는 "실제로 내가 멤버인 가족"에만 (god이 활성가족을 X로 바꿔도 멤버가 아니면 쓰기 불가)
create or replace function public.member_of(fid uuid)
returns boolean language sql stable security definer set search_path to 'public' as $function$
  select exists(select 1 from members where user_id = auth.uid() and family_id = fid);
$function$;

do $$
declare t text;
  tbls text[] := array[
    'baby_events','baby_growth','baby_logs','chat_reads','chat_rooms','chat_state',
    'family_room_out','invites','members','message_reactions','messages','msg_votes',
    'post_comments','post_likes','post_photos','post_votes','posts','push_subscriptions',
    'stories','story_comments','story_likes','story_views','visit_log'];
begin
  foreach t in array tbls loop
    execute format('alter policy tenant_write_ins on public.%I with check (member_of(family_id))', t);
    execute format('alter policy tenant_write_upd on public.%I using (member_of(family_id)) with check (member_of(family_id))', t);
    execute format('alter policy tenant_write_del on public.%I using (member_of(family_id))', t);
  end loop;
end $$;

-- active_family: god이면 멤버가 아니어도 헤더로 지정한 가족을 활성화(읽기 전용은 위 정책들이 보장)
create or replace function public.active_family()
returns uuid language plpgsql stable security definer set search_path to 'public' as $function$
declare v_hdr text; v_fid uuid; v_out uuid;
begin
  begin
    v_hdr := nullif(current_setting('request.headers', true), '')::json ->> 'x-family-id';
  exception when others then v_hdr := null; end;
  if v_hdr is not null and v_hdr ~* '^[0-9a-f-]{36}$' then
    begin v_fid := v_hdr::uuid; exception when others then v_fid := null; end;
  end if;
  if v_fid is not null then
    select family_id into v_out from members where user_id = auth.uid() and family_id = v_fid;
    if v_out is not null then return v_out; end if;
    if is_god() then return v_fid; end if;   -- god: 멤버 아니어도 보기 허용
  end if;
  select family_id into v_out from members where user_id = auth.uid()
    order by (role='parent') desc, joined_at asc limit 1;
  return v_out;
end $function$;
