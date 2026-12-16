-- Allow a member to choose their username once, during first-login setup
-- (while must_change_password is still true). Leadership can always change it.
create or replace function private.guard_profile_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or private.is_leader() then
    return new;
  end if;
  if new.id is distinct from old.id
     or (new.username is distinct from old.username and not old.must_change_password)
     or new.role is distinct from old.role
     or new.committee_id is distinct from old.committee_id
     or new.is_active is distinct from old.is_active
     or new.created_at is distinct from old.created_at then
    raise exception 'only leadership can change role, committee, username or active status';
  end if;
  return new;
end $$;
