alter table stories add column if not exists keep_as_post boolean not null default false;
alter table stories add column if not exists post_tags text[];
alter table stories add column if not exists post_category text;
