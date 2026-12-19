
alter table public.broadcasts add column if not exists sent int;
alter table public.broadcasts add column if not exists recipients int;
create or replace function public.admin_push_history() returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare r json;
begin
  if not admin_ok() then raise exception 'forbidden'; end if;
  select coalesce(json_agg(json_build_object('id', id, 'title', title, 'body', body, 'created_at', created_at, 'audience', audience, 'ignore_pref', ignore_pref,
    'sent', sent, 'recipients', recipients,
    'families', (select string_agg(coalesce(baby_name, name), ', ') from families f where f.id = any(b.family_ids))) order by created_at desc), '[]'::json)
  into r from (select * from broadcasts order by created_at desc limit 50) b;
  return r;
end $$;
