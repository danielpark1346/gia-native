-- 네이티브(FCM/APNs) 푸시 토큰 저장용 컬럼
alter table public.push_subscriptions add column if not exists native_token text;
alter table public.push_subscriptions add column if not exists platform text;   -- 'ios' | 'android' | null(웹)
-- 네이티브 행은 웹 암호키가 없으므로 nullable 로
alter table public.push_subscriptions alter column p256dh drop not null;
alter table public.push_subscriptions alter column auth drop not null;
create index if not exists idx_push_native on public.push_subscriptions (native_token) where native_token is not null;
