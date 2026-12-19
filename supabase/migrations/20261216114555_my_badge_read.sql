create or replace function my_badge()
returns int
language sql
security definer
set search_path = public
as $$
  select coalesce((select extra from push_badge where user_id = auth.uid()), 0);
$$;
