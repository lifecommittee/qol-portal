-- Optional vector knowledge base for the assistant (RAG layer).
create extension if not exists vector;
create table if not exists public.assistant_kb (
  id bigint generated always as identity primary key,
  content text not null,
  embedding vector(1536),
  created_at timestamptz not null default now()
);
alter table public.assistant_kb enable row level security;
-- No client policies: only the Edge Function (service role) reads/writes.
