alter table phone_verifications
  add column if not exists last_sent timestamptz,
  add column if not exists sends int not null default 0,
  add column if not exists sends_window timestamptz;
