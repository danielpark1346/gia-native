-- 이모티콘 만들기: 스타일을 여러 개 고른 묶음. 하나만 골랐으면 비워 두고 style만 씀
alter table public.sticker_ai_jobs add column if not exists styles text[];
