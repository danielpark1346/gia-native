-- 사진·영상마다 실제 찍은 시각 (사진 촬영 정보 EXIF / 영상 파일 안 기록). 모르면 비워 둠.
-- 앨범 보기에서 사진을 찍은 날짜 칸에 나눠 넣고, 같은 날 안에서는 찍은 순서로 정렬하는 데 씀.
alter table public.post_photos add column if not exists taken_at timestamptz;
