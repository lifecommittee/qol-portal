-- =====================================================================
-- QOL Portal — security fixes (run AFTER schema.sql / policies.sql)
-- Idempotent / rerun-safe: create or replace + drop ... if exists.
-- Run in: Supabase Dashboard > SQL Editor (as postgres).
--
-- Fixes:
--   a. Polls become immutable once the first vote exists (only the
--      `closed` flag may change), so voter anonymity cannot be
--      revoked after the fact and options cannot be swapped.
--   b. Anonymous suggestions store no author at all.
--   c. Inactive (frozen) accounts can no longer vote, suggest, or
--      express interest, even with a still-valid session.
--   d. activity_log insert rate limit: 120 rows/hour/actor.
--   e. Points rate limit tightened: 300 -> 60 ledger rows/hour/staff.
-- =====================================================================

begin;

-- ---------- c. Active-account helper ---------------------------------
-- True only when the caller has a profile and it is_active.
-- Security definer + empty search_path, same pattern as the other
-- private helpers, so it reads profiles bypassing RLS (no recursion).
create or replace function private.is_active_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active
  )
$$;

grant execute on function private.is_active_user() to authenticated;

-- ---------- a. Poll immutability after first vote --------------------
create or replace function private.guard_poll_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.poll_votes v where v.poll_id = old.id) then
    if new.question   is distinct from old.question
       or new.options    is distinct from old.options
       or new.anonymous  is distinct from old.anonymous
       or new.ends_on    is distinct from old.ends_on
       or new.created_by is distinct from old.created_by
       or new.created_at is distinct from old.created_at then
      raise exception 'poll is locked after the first vote: only closing it is allowed / الاستفتاء مقفل بعد أول صوت، لا يمكن تعديله إلا بإغلاقه';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists polls_guard on public.polls;
create trigger polls_guard before update on public.polls
  for each row execute function private.guard_poll_update();

-- ---------- b. Truly anonymous suggestions ---------------------------
-- author_id was NOT NULL in schema.sql; an anonymous row must be able
-- to store no author, so drop that constraint (idempotent: dropping a
-- NOT NULL that is already gone is a no-op in Postgres).
alter table public.suggestions alter column author_id drop not null;

create or replace function private.guard_suggestion_anonymous() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.anonymous then
    new.author_id := null;
  end if;
  return new;
end $$;

drop trigger if exists suggestions_anonymous_guard on public.suggestions;
create trigger suggestions_anonymous_guard
  before insert or update on public.suggestions
  for each row execute function private.guard_suggestion_anonymous();

-- NOTE: existing rows are intentionally left untouched. Anonymous
-- suggestions submitted before this fix still carry their author_id;
-- leadership may null them manually if the anonymity promise requires
-- it, e.g.:
--   update public.suggestions set author_id = null where anonymous;

-- ---------- c. Inactive accounts: recreate write policies ------------
-- Same conditions as policies.sql, plus private.is_active_user().
-- suggestions_insert additionally accepts the anonymous shape
-- (anonymous = true and author_id is null) produced by the trigger
-- above; a named suggestion must still be authored by the caller.
drop policy if exists poll_votes_insert on public.poll_votes;
create policy poll_votes_insert on public.poll_votes for insert to authenticated
  with check (voter_id = (select auth.uid()) and private.is_active_user());

drop policy if exists poll_votes_update on public.poll_votes;
create policy poll_votes_update on public.poll_votes for update to authenticated
  using (voter_id = (select auth.uid()) and private.is_active_user())
  with check (voter_id = (select auth.uid()) and private.is_active_user());

drop policy if exists suggestions_insert on public.suggestions;
create policy suggestions_insert on public.suggestions for insert to authenticated
  with check (
    private.is_active_user()
    and (author_id = (select auth.uid())
         or (anonymous and author_id is null))
  );

drop policy if exists opportunity_interest_insert on public.opportunity_interest;
create policy opportunity_interest_insert on public.opportunity_interest for insert to authenticated
  with check (member_id = private.my_member_id() and private.is_active_user());

-- ---------- d. activity_log spam limit -------------------------------
create or replace function private.guard_activity_log_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- SQL editor / service role (no auth user) is exempt.
  if new.actor_id is null then
    return new;
  end if;
  if (select count(*) from public.activity_log al
      where al.actor_id = new.actor_id
        and al.created_at > now() - interval '1 hour') >= 120 then
    raise exception 'activity log rate limit: 120 operations per hour / وصلت حد سجل النشاط لهذه الساعة';
  end if;
  return new;
end $$;

drop trigger if exists activity_log_guard on public.activity_log;
create trigger activity_log_guard before insert on public.activity_log
  for each row execute function private.guard_activity_log_insert();

-- ---------- e. Points cap: 60/hour (was 300) -------------------------
-- Same guard as policies.sql, only the limit changes. The existing
-- points_ledger_guard trigger already points at this function.
create or replace function private.guard_points_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.member_id = private.my_member_id() then
    raise exception 'you cannot award points to yourself';
  end if;
  if (select count(*) from public.points_ledger pl
      where pl.awarded_by = new.awarded_by
        and pl.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'points rate limit: 60 operations per hour';
  end if;
  return new;
end $$;

drop trigger if exists points_ledger_guard on public.points_ledger;
create trigger points_ledger_guard before insert on public.points_ledger
  for each row execute function private.guard_points_insert();

commit;

-- =====================================================================
-- Verify after running:
--   select count(*) from pg_policies where schemaname = 'public';
--     (unchanged: policies were recreated, not added)
--   select tgname from pg_trigger
--    where tgrelid in ('public.polls'::regclass,
--                      'public.suggestions'::regclass,
--                      'public.activity_log'::regclass,
--                      'public.points_ledger'::regclass)
--      and not tgisinternal;
--     (expect polls_guard, suggestions_anonymous_guard,
--      activity_log_guard, points_ledger_guard)
-- Freezing an account: also ban the user in Authentication >
-- Users in the Dashboard so existing sessions/refresh tokens die;
-- is_active alone only blocks the writes covered above.
-- =====================================================================
