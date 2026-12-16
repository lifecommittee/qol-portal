-- ---------- 2. Helper functions (private, security definer) ----------
-- Owned by postgres, so they read profiles/members bypassing RLS.
-- That is what prevents infinite recursion inside the policies below.
create or replace function private.my_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = (select auth.uid()) and p.is_active
$$;

create or replace function private.my_committee() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.committee_id from public.profiles p where p.id = (select auth.uid()) and p.is_active
$$;

create or replace function private.is_leader() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() = 'leader', false)
$$;

create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() in ('supervisor', 'leader'), false)
$$;

create or replace function private.can_manage_committee(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    private.is_leader()
    or (private.my_role() = 'supervisor' and cid is not null and cid = private.my_committee()),
    false)
$$;

create or replace function private.my_member_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select m.id from public.members m where m.profile_id = (select auth.uid())
$$;

-- Is this member row inside the caller's management scope?
-- Leader: everyone. Supervisor: own committee, incl. extra committees.
create or replace function private.member_in_scope(mid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    private.is_leader()
    or (private.my_role() = 'supervisor' and exists (
          select 1 from public.members m
          where m.id = mid
            and private.my_committee() is not null
            and (m.committee_id = private.my_committee()
                 or private.my_committee() = any (m.extra_committee_ids)))),
    false)
$$;

-- ---------- 3. New auth user -> profile (always member) + member row --
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  base text;
  uname text;
  n integer := 0;
  display_name text;
begin
  base := lower(coalesce(nullif(new.raw_user_meta_data ->> 'username', ''),
                         split_part(coalesce(new.email, ''), '@', 1), 'member'));
  base := regexp_replace(base, '[^a-z0-9_.-]', '_', 'g');
  base := left(base, 20);
  if char_length(base) < 3 then base := base || 'member'; end if;
  uname := base;
  while exists (select 1 from public.profiles p where p.username = uname) loop
    n := n + 1;
    uname := left(base, 20) || '_' || n::text;
  end loop;

  display_name := left(coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), uname), 80);

  insert into public.profiles (id, username, full_name, role)
  values (new.id, uname, display_name, 'member')
  on conflict (id) do nothing;

  insert into public.members (profile_id, name)
  values (new.id, left(display_name, 80))
  on conflict (profile_id) do nothing;

  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------- 4. Column guards (RLS is row-level; these protect columns) -
-- auth.uid() is null in the SQL editor / service role: allow, so the
-- owner can promote the first leader by hand.
create or replace function private.guard_profile_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or private.is_leader() then
    return new;
  end if;
  if new.id is distinct from old.id
     or new.username is distinct from old.username
     or new.role is distinct from old.role
     or new.committee_id is distinct from old.committee_id
     or new.is_active is distinct from old.is_active
     or new.created_at is distinct from old.created_at then
    raise exception 'only leadership can change role, committee, username or active status';
  end if;
  return new;
end $$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles
  for each row execute function private.guard_profile_update();

-- A member may flip only lb_hide / show_in_directory on their own row.
create or replace function private.guard_member_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or private.is_staff() then
    return new;
  end if;
  if new.id is distinct from old.id
     or new.profile_id is distinct from old.profile_id
     or new.name is distinct from old.name
     or new.committee_id is distinct from old.committee_id
     or new.extra_committee_ids is distinct from old.extra_committee_ids
     or new.title is distinct from old.title
     or new.status is distinct from old.status
     or new.is_demo is distinct from old.is_demo
     or new.deleted_at is distinct from old.deleted_at
     or new.created_at is distinct from old.created_at then
    raise exception 'members can only change directory/leaderboard visibility';
  end if;
  return new;
end $$;

drop trigger if exists members_guard on public.members;
create trigger members_guard before update on public.members
  for each row execute function private.guard_member_update();

-- Points: no self-awards, max 300 ledger rows per staff member per hour.
create or replace function private.guard_points_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.member_id = private.my_member_id() then
    raise exception 'you cannot award points to yourself';
  end if;
  if (select count(*) from public.points_ledger pl
      where pl.awarded_by = new.awarded_by
        and pl.created_at > now() - interval '1 hour') >= 300 then
    raise exception 'points rate limit: 300 operations per hour';
  end if;
  return new;
end $$;

drop trigger if exists points_ledger_guard on public.points_ledger;
create trigger points_ledger_guard before insert on public.points_ledger
  for each row execute function private.guard_points_insert();

-- Votes: poll must be open, in date, and the option must exist.
create or replace function private.guard_poll_vote() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p public.polls%rowtype;
begin
  select * into p from public.polls where id = new.poll_id;
  if not found then raise exception 'poll not found'; end if;
  if p.closed or (p.ends_on is not null and p.ends_on < current_date) then
    raise exception 'poll is closed';
  end if;
  if new.option_index >= jsonb_array_length(p.options) then
    raise exception 'option_index out of range';
  end if;
  return new;
end $$;

drop trigger if exists poll_votes_guard on public.poll_votes;
create trigger poll_votes_guard before insert or update on public.poll_votes
  for each row execute function private.guard_poll_vote();

-- Leader-only activity log cleanup, callable via RPC.
create or replace function public.clear_activity_log(older_than_days integer default 90)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  removed bigint;
begin
  if not private.is_leader() then
    raise exception 'leadership only';
  end if;
  delete from public.activity_log
  where created_at < now() - make_interval(days => greatest(older_than_days, 0));
  get diagnostics removed = row_count;
  return removed;
end $$;

-- ---------- 5. Row Level Security -------------------------------------
alter table public.committees           enable row level security;
alter table public.profiles             enable row level security;
alter table public.members              enable row level security;
alter table public.points_ledger        enable row level security;
alter table public.trophies             enable row level security;
alter table public.trophy_awards        enable row level security;
alter table public.attendance_sessions  enable row level security;
alter table public.attendance_records   enable row level security;
alter table public.announcements        enable row level security;
alter table public.opportunities        enable row level security;
alter table public.opportunity_interest enable row level security;
alter table public.polls                enable row level security;
alter table public.poll_votes           enable row level security;
alter table public.suggestions          enable row level security;
alter table public.guest_suggestions    enable row level security;
alter table public.activity_log         enable row level security;
alter table public.app_settings         enable row level security;

-- committees
drop policy if exists committees_read on public.committees;
create policy committees_read on public.committees for select to authenticated using (true);
drop policy if exists committees_write on public.committees;
create policy committees_write on public.committees for all to authenticated
  using (private.is_leader()) with check (private.is_leader());

-- profiles: own row, staff see all, leader edits any, self edits guarded columns.
-- No insert/delete policy: rows come from the auth trigger, go with the auth user.
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.is_staff());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid()) or private.is_leader())
  with check (id = (select auth.uid()) or private.is_leader());

-- members: own row, staff scope, opt-in directory. Staff manage in scope
-- (soft-delete = set deleted_at); hard delete is leader-only.
drop policy if exists members_read on public.members;
create policy members_read on public.members for select to authenticated
  using (
    profile_id = (select auth.uid())
    or private.member_in_scope(id)
    or (show_in_directory and deleted_at is null and not is_demo)
  );
drop policy if exists members_insert on public.members;
create policy members_insert on public.members for insert to authenticated
  with check (private.can_manage_committee(committee_id));
drop policy if exists members_update on public.members;
create policy members_update on public.members for update to authenticated
  using (profile_id = (select auth.uid()) or private.member_in_scope(id))
  with check (profile_id = (select auth.uid()) or private.member_in_scope(id));
drop policy if exists members_delete on public.members;
create policy members_delete on public.members for delete to authenticated
  using (private.is_leader());

-- points_ledger: append-only. No update/delete policy exists, on purpose.
drop policy if exists points_read on public.points_ledger;
create policy points_read on public.points_ledger for select to authenticated
  using (member_id = private.my_member_id() or private.member_in_scope(member_id));
drop policy if exists points_insert on public.points_ledger;
create policy points_insert on public.points_ledger for insert to authenticated
  with check (
    private.is_staff()
    and awarded_by = (select auth.uid())
    and member_id is distinct from private.my_member_id()
    and private.member_in_scope(member_id)
  );

-- trophies / trophy_awards
drop policy if exists trophies_read on public.trophies;
create policy trophies_read on public.trophies for select to authenticated using (true);
drop policy if exists trophies_write on public.trophies;
create policy trophies_write on public.trophies for all to authenticated
  using (private.is_leader()) with check (private.is_leader());

drop policy if exists trophy_awards_read on public.trophy_awards;
create policy trophy_awards_read on public.trophy_awards for select to authenticated
  using (member_id = private.my_member_id() or private.member_in_scope(member_id));
drop policy if exists trophy_awards_insert on public.trophy_awards;
create policy trophy_awards_insert on public.trophy_awards for insert to authenticated
  with check (
    private.is_staff()
    and awarded_by = (select auth.uid())
    and private.member_in_scope(member_id)
  );
drop policy if exists trophy_awards_delete on public.trophy_awards;
create policy trophy_awards_delete on public.trophy_awards for delete to authenticated
  using (private.is_leader());

-- attendance
drop policy if exists attendance_sessions_read on public.attendance_sessions;
create policy attendance_sessions_read on public.attendance_sessions
  for select to authenticated using (true);
drop policy if exists attendance_sessions_insert on public.attendance_sessions;
create policy attendance_sessions_insert on public.attendance_sessions for insert to authenticated
  with check (private.can_manage_committee(committee_id)
              and created_by = (select auth.uid()));
drop policy if exists attendance_sessions_update on public.attendance_sessions;
create policy attendance_sessions_update on public.attendance_sessions for update to authenticated
  using (private.can_manage_committee(committee_id))
  with check (private.can_manage_committee(committee_id));
drop policy if exists attendance_sessions_delete on public.attendance_sessions;
create policy attendance_sessions_delete on public.attendance_sessions for delete to authenticated
  using (private.can_manage_committee(committee_id));

drop policy if exists attendance_records_read on public.attendance_records;
create policy attendance_records_read on public.attendance_records for select to authenticated
  using (member_id = private.my_member_id() or private.member_in_scope(member_id));
drop policy if exists attendance_records_insert on public.attendance_records;
create policy attendance_records_insert on public.attendance_records for insert to authenticated
  with check (private.member_in_scope(member_id));
drop policy if exists attendance_records_delete on public.attendance_records;
create policy attendance_records_delete on public.attendance_records for delete to authenticated
  using (private.member_in_scope(member_id));

-- announcements: everyone sees general + own-committee; staff see all.
-- Supervisors post only to their own committee; leader posts anywhere.
drop policy if exists announcements_read on public.announcements;
create policy announcements_read on public.announcements for select to authenticated
  using (
    target_committee_id is null
    or target_committee_id = private.my_committee()
    or private.is_staff()
  );
drop policy if exists announcements_insert on public.announcements;
create policy announcements_insert on public.announcements for insert to authenticated
  with check (created_by = (select auth.uid())
              and private.can_manage_committee(target_committee_id));
drop policy if exists announcements_update on public.announcements;
create policy announcements_update on public.announcements for update to authenticated
  using (private.can_manage_committee(target_committee_id))
  with check (private.can_manage_committee(target_committee_id));
drop policy if exists announcements_delete on public.announcements;
create policy announcements_delete on public.announcements for delete to authenticated
  using (private.can_manage_committee(target_committee_id));

-- opportunities + interest
drop policy if exists opportunities_read on public.opportunities;
create policy opportunities_read on public.opportunities for select to authenticated using (true);
drop policy if exists opportunities_insert on public.opportunities;
create policy opportunities_insert on public.opportunities for insert to authenticated
  with check (private.can_manage_committee(committee_id)
              and created_by = (select auth.uid()));
drop policy if exists opportunities_update on public.opportunities;
create policy opportunities_update on public.opportunities for update to authenticated
  using (private.can_manage_committee(committee_id))
  with check (private.can_manage_committee(committee_id));
drop policy if exists opportunities_delete on public.opportunities;
create policy opportunities_delete on public.opportunities for delete to authenticated
  using (private.can_manage_committee(committee_id));

drop policy if exists opportunity_interest_read on public.opportunity_interest;
create policy opportunity_interest_read on public.opportunity_interest for select to authenticated
  using (member_id = private.my_member_id() or private.member_in_scope(member_id));
drop policy if exists opportunity_interest_insert on public.opportunity_interest;
create policy opportunity_interest_insert on public.opportunity_interest for insert to authenticated
  with check (member_id = private.my_member_id());
drop policy if exists opportunity_interest_delete on public.opportunity_interest;
create policy opportunity_interest_delete on public.opportunity_interest for delete to authenticated
  using (member_id = private.my_member_id() or private.member_in_scope(member_id));

-- polls + votes. Anonymous votes: nobody but the voter can read the row,
-- not even leadership. (Aggregate counts need a definer view/RPC later.)
drop policy if exists polls_read on public.polls;
create policy polls_read on public.polls for select to authenticated using (true);
drop policy if exists polls_insert on public.polls;
create policy polls_insert on public.polls for insert to authenticated
  with check (private.is_staff() and created_by = (select auth.uid()));
drop policy if exists polls_update on public.polls;
create policy polls_update on public.polls for update to authenticated
  using (private.is_staff()) with check (private.is_staff());
drop policy if exists polls_delete on public.polls;
create policy polls_delete on public.polls for delete to authenticated
  using (private.is_staff());

drop policy if exists poll_votes_read on public.poll_votes;
create policy poll_votes_read on public.poll_votes for select to authenticated
  using (
    voter_id = (select auth.uid())
    or (private.is_staff() and exists (
          select 1 from public.polls p where p.id = poll_id and not p.anonymous))
  );
drop policy if exists poll_votes_insert on public.poll_votes;
create policy poll_votes_insert on public.poll_votes for insert to authenticated
  with check (voter_id = (select auth.uid()));
drop policy if exists poll_votes_update on public.poll_votes;
create policy poll_votes_update on public.poll_votes for update to authenticated
  using (voter_id = (select auth.uid()))
  with check (voter_id = (select auth.uid()));
drop policy if exists poll_votes_delete on public.poll_votes;
create policy poll_votes_delete on public.poll_votes for delete to authenticated
  using (voter_id = (select auth.uid()));

-- suggestions: author + staff read, leader manages status.
drop policy if exists suggestions_read on public.suggestions;
create policy suggestions_read on public.suggestions for select to authenticated
  using (author_id = (select auth.uid()) or private.is_staff());
drop policy if exists suggestions_insert on public.suggestions;
create policy suggestions_insert on public.suggestions for insert to authenticated
  with check (author_id = (select auth.uid()));
drop policy if exists suggestions_update on public.suggestions;
create policy suggestions_update on public.suggestions for update to authenticated
  using (private.is_leader()) with check (private.is_leader());
drop policy if exists suggestions_delete on public.suggestions;
create policy suggestions_delete on public.suggestions for delete to authenticated
  using (private.is_leader()
         or (author_id = (select auth.uid()) and status = 'new'));

-- guest_suggestions: anyone may drop one in, only leadership reads.
-- Client note: insert WITHOUT .select() afterwards, or RLS blocks the return.
drop policy if exists guest_suggestions_insert on public.guest_suggestions;
create policy guest_suggestions_insert on public.guest_suggestions
  for insert to anon, authenticated with check (true);
drop policy if exists guest_suggestions_read on public.guest_suggestions;
create policy guest_suggestions_read on public.guest_suggestions for select to authenticated
  using (private.is_leader());
drop policy if exists guest_suggestions_delete on public.guest_suggestions;
create policy guest_suggestions_delete on public.guest_suggestions for delete to authenticated
  using (private.is_leader());

-- activity_log: append own, leader reads. Cleanup via clear_activity_log().
drop policy if exists activity_log_insert on public.activity_log;
create policy activity_log_insert on public.activity_log for insert to authenticated
  with check (actor_id = (select auth.uid()));
drop policy if exists activity_log_read on public.activity_log;
create policy activity_log_read on public.activity_log for select to authenticated
  using (private.is_leader());

-- app_settings: all read, leader writes.
drop policy if exists app_settings_read on public.app_settings;
create policy app_settings_read on public.app_settings for select to authenticated using (true);
drop policy if exists app_settings_write on public.app_settings;
create policy app_settings_write on public.app_settings for all to authenticated
  using (private.is_leader()) with check (private.is_leader());

-- ---------- 6. Views ---------------------------------------------------
-- Deliberately security-definer (security_invoker = false): a leaderboard
-- must aggregate rows the caller cannot read directly. Each view exposes
-- only the columns below, filters demo/hidden/deleted members, and is
-- granted to authenticated only. Supabase's advisor will flag these;
-- that is expected and accepted for these two narrow views.
create or replace view public.leaderboard
with (security_invoker = false) as
select
  m.id as member_id,
  m.name,
  m.committee_id,
  coalesce(sum(pl.delta), 0)::bigint as total_points
from public.members m
left join public.points_ledger pl on pl.member_id = m.id
where not m.is_demo
  and not m.lb_hide
  and m.deleted_at is null
  and m.status = 'active'
group by m.id, m.name, m.committee_id;

create or replace view public.member_directory
with (security_invoker = false) as
select
  m.id,
  m.name,
  m.title,
  m.committee_id
from public.members m
where m.show_in_directory
  and not m.is_demo
  and m.deleted_at is null
  and m.status = 'active';

-- ---------- 7. Grants (least privilege, RLS still applies) -------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select, insert, update, delete on public.committees           to authenticated;
grant select, update                 on public.profiles             to authenticated;
grant select, insert, update, delete on public.members              to authenticated;
grant select, insert                 on public.points_ledger        to authenticated;
grant select, insert, update, delete on public.trophies             to authenticated;
grant select, insert, delete         on public.trophy_awards        to authenticated;
grant select, insert, update, delete on public.attendance_sessions  to authenticated;
grant select, insert, delete         on public.attendance_records   to authenticated;
grant select, insert, update, delete on public.announcements        to authenticated;
grant select, insert, update, delete on public.opportunities        to authenticated;
grant select, insert, delete         on public.opportunity_interest to authenticated;
grant select, insert, update, delete on public.polls                to authenticated;
grant select, insert, update, delete on public.poll_votes           to authenticated;
grant select, insert, update, delete on public.suggestions          to authenticated;
grant insert                         on public.guest_suggestions    to anon;
grant select, insert, delete         on public.guest_suggestions    to authenticated;
grant select, insert                 on public.activity_log         to authenticated;
grant select, insert, update, delete on public.app_settings         to authenticated;

grant select on public.leaderboard      to authenticated;
grant select on public.member_directory to authenticated;

-- Identity sequences behind the two append-only logs.
grant usage, select on sequence public.points_ledger_id_seq to authenticated;
grant usage, select on sequence public.activity_log_id_seq  to authenticated;

-- Helpers must be executable by authenticated or RLS policies fail.
grant execute on function private.my_role()                    to authenticated;
grant execute on function private.my_committee()               to authenticated;
grant execute on function private.is_leader()                  to authenticated;
grant execute on function private.is_staff()                   to authenticated;
grant execute on function private.can_manage_committee(uuid)   to authenticated;
grant execute on function private.my_member_id()               to authenticated;
grant execute on function private.member_in_scope(uuid)        to authenticated;
grant execute on function public.clear_activity_log(integer)   to authenticated;

-- ---------- 8. Seed committees -----------------------------------------
insert into public.committees (name) values
  ('اللجنة الإعلامية'),
  ('اللجنة العلمية'),
  ('القبول والتسجيل'),
  ('العلاقات العامة'),
  ('الديكور والمكان')
on conflict (name) do nothing;


