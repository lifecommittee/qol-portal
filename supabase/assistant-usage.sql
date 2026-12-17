create table if not exists public.assistant_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  created_at timestamptz not null default now()
);
create index if not exists assistant_usage_user_time on public.assistant_usage (user_id, created_at desc);
alter table public.assistant_usage enable row level security;
revoke all on public.assistant_usage from anon, authenticated;
grant select, insert, delete on public.assistant_usage to service_role;
