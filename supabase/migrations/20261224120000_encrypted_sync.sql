-- Encrypted sync for optional accounts.
--
-- In Supabase: SQL Editor, New query, paste this whole file, Run. Supabase
-- may warn about "destructive operations": that's the "drop policy if exists"
-- lines and the delete inside delete_my_account(). Running the file again is
-- safe: it changes nothing and loses nothing. The last statement prints a
-- list of checks, and every row should say "ok".
--
-- Nothing stored here can be read here. sync_keys holds each person's data
-- key, encrypted once by their passphrase and once by their recovery key.
-- sync_records holds what they've entered, encrypted by that data key. All of
-- it is encrypted on their device first (lib/crypto.ts). What the server can
-- see is the type of each record, how many there are, when each last changed,
-- whether it was deleted, and its rough size.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.sync_keys (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- A random name for this data key. Starting sync over makes a new one.
  key_id uuid not null,
  version smallint not null,
  -- The data key, encrypted by the passphrase (PBKDF2-SHA256, AES-GCM).
  passphrase_salt text not null check (passphrase_salt ~ '^[A-Za-z0-9+/]{22}==$'),
  passphrase_iterations integer not null check (passphrase_iterations >= 600000),
  passphrase_iv text not null check (passphrase_iv ~ '^[A-Za-z0-9+/]{16}$'),
  passphrase_wrapped_key text not null check (passphrase_wrapped_key ~ '^[A-Za-z0-9+/]{64}$'),
  -- The same data key, encrypted by the recovery key (HKDF, AES-GCM).
  recovery_salt text not null check (recovery_salt ~ '^[A-Za-z0-9+/]{22}==$'),
  recovery_iv text not null check (recovery_iv ~ '^[A-Za-z0-9+/]{16}$'),
  recovery_wrapped_key text not null check (recovery_wrapped_key ~ '^[A-Za-z0-9+/]{64}$'),
  unique (user_id, key_id)
);

create table if not exists public.sync_records (
  user_id uuid not null,
  -- Scrambled on the device, so it says nothing about the record.
  id uuid not null,
  key_id uuid not null,
  type text not null check (type ~ '^[a-z_]{1,32}$'),
  -- When it was last edited, by that device's clock, in milliseconds.
  updated_at bigint not null check (updated_at between 0 and 253402300799999),
  deleted boolean not null,
  iv text not null check (iv ~ '^[A-Za-z0-9+/]{16}$'),
  data text not null check (length(data) <= 200000 and data ~ '^[A-Za-z0-9+/]+={0,2}$'),
  -- The order changes reached the server. Set below, never by a device.
  seq bigint not null,
  primary key (user_id, id),
  -- Only records encrypted with the account's current key get in, and
  -- deleting that key deletes everything it encrypted.
  foreign key (user_id, key_id) references public.sync_keys (user_id, key_id) on delete cascade
);

create index if not exists sync_records_user_seq on public.sync_records (user_id, seq);

comment on table public.sync_keys is 'Encrypted on people''s devices. Can''t be read here.';
comment on table public.sync_records is 'Encrypted on people''s devices. Can''t be read here.';

-- ---------------------------------------------------------------------------
-- Rules for every write
-- ---------------------------------------------------------------------------

create sequence if not exists public.sync_records_seq;

create or replace function public.sync_records_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- One writer at a time per account, until it commits. Without this, one
  -- device could be given number 10 and another number 11, and 11 could be
  -- saved first: anyone who read 11 would then never go back for 10.
  perform pg_advisory_xact_lock(hashtextextended('sync_records ' || new.user_id, 0));
  -- The last edit wins. An older one, or the same one sent twice, is skipped.
  if tg_op = 'UPDATE' and new.updated_at <= old.updated_at then
    return null;
  end if;
  new.seq := nextval('public.sync_records_seq');
  return new;
end;
$$;

create or replace trigger sync_records_stamp
  before insert or update on public.sync_records
  for each row execute function public.sync_records_stamp();

-- 20 MB is about 25,000 records: far more than anyone types in, and small
-- enough that one account can't fill the database for everyone else.
create or replace function public.sync_records_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (
    select sum(octet_length(data)) > 20000000
    from public.sync_records
    where user_id = (select auth.uid())
  ) then
    raise exception 'This account is full.' using errcode = 'program_limit_exceeded';
  end if;
  return null;
end;
$$;

create or replace trigger sync_records_limit
  after insert or update on public.sync_records
  for each statement execute function public.sync_records_limit();

-- ---------------------------------------------------------------------------
-- Who can reach what
-- ---------------------------------------------------------------------------

alter table public.sync_keys enable row level security;
alter table public.sync_records enable row level security;

drop policy if exists "Only your own keys" on public.sync_keys;
create policy "Only your own keys" on public.sync_keys
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Only your own records" on public.sync_records;
create policy "Only your own records" on public.sync_records
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Start from nothing, whatever this project grants by default. Signed-out
-- visitors (anon) stay at nothing.
revoke all on table public.sync_keys, public.sync_records from public, anon, authenticated;
revoke all on sequence public.sync_records_seq from public, anon, authenticated;

grant select, insert, delete on table public.sync_keys to authenticated;
-- A new passphrase or recovery key, never a different account or data key.
grant update (
  passphrase_salt, passphrase_iterations, passphrase_iv, passphrase_wrapped_key,
  recovery_salt, recovery_iv, recovery_wrapped_key
) on table public.sync_keys to authenticated;
-- No delete: a deleted record stays as an encrypted note saying so, for the
-- other devices to read.
grant select, insert, update on table public.sync_records to authenticated;
grant usage on sequence public.sync_records_seq to authenticated;

-- ---------------------------------------------------------------------------
-- Deleting an account
-- ---------------------------------------------------------------------------

-- Deletes whoever calls it, and nobody else: it takes no arguments, and the
-- id comes from the caller's own sign-in. It runs as its owner because nobody
-- can delete from auth.users themselves; this is why no secret key is needed
-- anywhere. The keys and records go with the user (on delete cascade).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
-- If anything would be hidden from this function, fail instead of deleting half.
set row_security = off
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not signed in.' using errcode = 'insufficient_privilege';
  end if;
  delete from public.sync_keys where user_id = me;
  delete from auth.users where id = me;
  -- Supabase can keep a log of sign-ins in the database, emails included,
  -- and it isn't cleared with the user. Clears this person's part of it,
  -- unless this project has no such table or doesn't allow it.
  begin
    delete from auth.audit_log_entries where payload ->> 'actor_id' = me::text;
  exception
    when undefined_table or insufficient_privilege then null;
  end;
end;
$$;

revoke all on function public.delete_my_account() from public, anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;
-- These only ever run as triggers.
revoke all on function public.sync_records_stamp() from public, anon, authenticated;
revoke all on function public.sync_records_limit() from public, anon, authenticated;

-- Let the API know about the new tables straight away.
notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- Checks: every row should say "ok"
-- ---------------------------------------------------------------------------
-- If only the last one says PROBLEM, everything works, but emails would stay
-- in the sign-in log after an account is deleted. Turn that log off instead:
-- Authentication, Audit Logs, "Write audit logs to the database".

select
  checks.name as "check",
  case when checks.ok then 'ok' else 'PROBLEM' end as result
from (
  values
    (
      'Row Level Security is on for both tables',
      (
        select bool_and(relrowsecurity)
        from pg_class
        where oid in ('public.sync_keys'::regclass, 'public.sync_records'::regclass)
      )
    ),
    (
      'Signed-out visitors can''t reach either table',
      not has_any_column_privilege('anon', 'public.sync_keys', 'select, insert, update, references')
      and not has_any_column_privilege('anon', 'public.sync_records', 'select, insert, update, references')
      and not has_table_privilege('anon', 'public.sync_keys', 'delete, truncate, trigger')
      and not has_table_privilege('anon', 'public.sync_records', 'delete, truncate, trigger')
    ),
    (
      'Signed-in people can sync',
      has_table_privilege('authenticated', 'public.sync_keys', 'select')
      and has_table_privilege('authenticated', 'public.sync_keys', 'insert')
      and has_table_privilege('authenticated', 'public.sync_records', 'select')
      and has_table_privilege('authenticated', 'public.sync_records', 'insert')
      and has_table_privilege('authenticated', 'public.sync_records', 'update')
      and has_sequence_privilege('authenticated', 'public.sync_records_seq', 'usage')
    ),
    (
      'Only signed-in people can delete an account',
      has_function_privilege('authenticated', 'public.delete_my_account()', 'execute')
      and not has_function_privilege('anon', 'public.delete_my_account()', 'execute')
    ),
    (
      'Deleting an account can remove its sign-in too',
      (
        select has_table_privilege(owner.oid, 'auth.users', 'delete') and (owner.rolbypassrls or owner.rolsuper)
        from pg_proc
        join pg_roles owner on owner.oid = pg_proc.proowner
        where pg_proc.oid = 'public.delete_my_account()'::regprocedure
      )
    ),
    (
      'Deleting an account clears its sign-in log',
      (
        select
          to_regclass('auth.audit_log_entries') is null
          or (
            has_table_privilege(proowner, to_regclass('auth.audit_log_entries'), 'select')
            and has_table_privilege(proowner, to_regclass('auth.audit_log_entries'), 'delete')
          )
        from pg_proc
        where oid = 'public.delete_my_account()'::regprocedure
      )
    )
) as checks (name, ok);
