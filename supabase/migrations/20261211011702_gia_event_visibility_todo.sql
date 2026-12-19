alter table public.baby_events drop constraint if exists baby_events_kind_check;
alter table public.baby_events add constraint baby_events_kind_check check (kind = any (array['vaccine','hospital','checkup','anniv','family','etc','todo']));
alter table public.baby_events add column if not exists vis_chon int not null default 99 check (vis_chon >= -1 and vis_chon <= 99);
alter table public.baby_events add column if not exists vis_phones text[] not null default '{}';

drop policy ev_select on public.baby_events;
create policy ev_select on public.baby_events for select to authenticated using (
  is_member() and (
    is_god() or created_by = auth.uid()
    or (vis_chon >= 0 and my_chon() <= vis_chon)
    or (my_phone() = any(vis_phones))
  )
);
