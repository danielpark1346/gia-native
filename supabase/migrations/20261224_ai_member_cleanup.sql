-- 회원탈퇴하거나 가족에서 나가면 그 사람의 나모 대화·설정·동의·이용 횟수도 같이 지워짐 (members 줄에 묶음)
-- 휴대폰을 바꿔 다시 로그인하면 서버가 옛 members 줄을 새 계정 것으로 바꿔 넣음(join_family·join_by_code·claim_my_memberships) → 그때는 지우지 않고 새 계정으로 옮김
alter table public.ai_consents add column if not exists family_id uuid;
alter table public.ai_chat_usage add column if not exists family_id uuid;
update public.ai_consents c set family_id = (select m.family_id from members m where m.user_id = c.user_id order by (m.role = 'parent') desc, m.joined_at limit 1) where family_id is null;
update public.ai_chat_usage c set family_id = (select m.family_id from members m where m.user_id = c.user_id order by (m.role = 'parent') desc, m.joined_at limit 1) where family_id is null;

create or replace function private.ai_member_move() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_new uuid := auth.uid(); v_ctx text;
begin
  if v_new is null or v_new = old.user_id then return old; end if;
  get diagnostics v_ctx = pg_context;
  if v_ctx !~ 'function (public\.)?(join_family|join_by_code|claim_my_memberships)\(' then return old; end if;   -- 내보내기·탈퇴는 옮기지 않음
  update ai_msgs set user_id = v_new where user_id = old.user_id and family_id = old.family_id;
  update ai_prefs set user_id = v_new where user_id = old.user_id and family_id = old.family_id and not exists (select 1 from ai_prefs x where x.user_id = v_new and x.family_id = old.family_id);
  update ai_consents set user_id = v_new where user_id = old.user_id and family_id = old.family_id and not exists (select 1 from ai_consents x where x.user_id = v_new);
  update ai_chat_usage u set user_id = v_new where u.user_id = old.user_id and u.family_id = old.family_id and not exists (select 1 from ai_chat_usage x where x.user_id = v_new and x.day = u.day);
  return old;
end $$;
revoke all on function private.ai_member_move() from public, anon, authenticated;
create or replace trigger ai_member_move before delete on public.members for each row execute function private.ai_member_move();

-- 확인은 끝날 때(deferred): 옮긴 뒤에 새 members 줄이 만들어지는 경우가 있음
alter table public.ai_msgs add constraint ai_msgs_member_fk foreign key (user_id, family_id) references public.members (user_id, family_id) on delete cascade deferrable initially deferred;
alter table public.ai_prefs add constraint ai_prefs_member_fk foreign key (user_id, family_id) references public.members (user_id, family_id) on delete cascade deferrable initially deferred;
alter table public.ai_consents add constraint ai_consents_member_fk foreign key (user_id, family_id) references public.members (user_id, family_id) on delete cascade deferrable initially deferred;
alter table public.ai_chat_usage add constraint ai_chat_usage_member_fk foreign key (user_id, family_id) references public.members (user_id, family_id) on delete cascade deferrable initially deferred;
create index if not exists ai_msgs_member on public.ai_msgs (user_id, family_id);

do $do$
declare s text; t text;
begin
  s := pg_get_functiondef('public.ai_consent(boolean)'::regprocedure);
  t := replace(s, 'insert into ai_consents (user_id, chat, on_at, off_at) values (auth.uid(), p_on,', 'insert into ai_consents (user_id, family_id, chat, on_at, off_at) values (auth.uid(), (select m.family_id from members m where m.user_id = auth.uid() order by (m.family_id = active_family()) desc nulls last, (m.role = ''parent'') desc, m.joined_at limit 1), p_on,'); if t = s then raise exception 'e1'; end if; execute t;
  s := pg_get_functiondef('public.ai_chat_begin(uuid,uuid,uuid)'::regprocedure);
  t := replace(s, 'insert into ai_chat_usage (user_id, day, n) values (p_user, d, 1)', 'insert into ai_chat_usage (user_id, family_id, day, n) values (p_user, p_family, d, 1)'); if t = s then raise exception 'e2'; end if; execute t;
end $do$;
