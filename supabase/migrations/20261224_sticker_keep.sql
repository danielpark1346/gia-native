-- 이모티콘 그림을 서버가 먼저 잠깐 보관: 그리는 도중 앱이 꺼지거나 뒤로 가도 다시 그리지 않고 받아 감. 이틀 뒤 그림은 비움
create table if not exists public.sticker_ai_keep (
  id bigint generated always as identity primary key,
  job_id uuid not null references public.sticker_ai_jobs (id) on delete cascade,
  kind text not null,                 -- cand 후보 4개 · sheet 표현 4개 · item 표현 하나
  items int[] not null default '{}',
  image text,                         -- webp base64
  created_at timestamptz not null default now()
);
create index if not exists sticker_ai_keep_job on public.sticker_ai_keep (job_id, id);
alter table public.sticker_ai_keep enable row level security;
select cron.schedule('gia-sticker-keep-clear', '25 * * * *', $$update public.sticker_ai_keep set image = null where image is not null and created_at < now() - interval '2 days'$$);
-- 후보를 그리는 중에 앱이 꺼진 묶음도 이어서 할 수 있게
do $do$
declare s text := pg_get_functiondef('public.sticker_ai_status()'::regprocedure); t text;
begin
  t := replace(s, 'or cardinality(cand_paths) > 0)', $a$or cardinality(cand_paths) > 0 or exists (select 1 from sticker_ai_keep k where k.job_id = sticker_ai_jobs.id and k.kind = 'cand' and k.image is not null))$a$);
  if t = s then raise exception 'k1'; end if; execute t;
end $do$;
