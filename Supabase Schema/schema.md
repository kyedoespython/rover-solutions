# Festre Database Schema

Canonical Supabase (PostgreSQL) schema for Festre. Every table is owned by the
Flask backend (`main/src/routes` and `main/src/services`); the browser never
reads or writes these tables directly.

## Conventions

- **Primary keys:** `uuid` with `default gen_random_uuid()`.
- **Timestamps:** always `timestamptz`, defaulted to `now()` unless noted.
- **Foreign keys:** every relationship uses an explicit reference id with a
  deliberate `on delete` rule (`cascade` for user-owned data, `set null` where
  history should survive deletion).
- **Ownership:** per-account tables carry `user_id uuid not null` referencing
  `accounts(user_id)`.
- **Row Level Security:** enabled on every table with an explicit deny-all
  policy for `anon` and `authenticated`; Flask uses the server-only
  `SUPABASE_SECRET_KEY` (`service_role`), which bypasses RLS.
- **Voice Assistant preference:** not stored in the database; it lives in the
  browser per account (`localStorage`).
- **Voice/pipeline audio:** recordings are never stored in the database.
  `pipeline_files` stores markdown only; legacy `"Festre Voice"` files live in
  the private `Festre Audio Files` Storage bucket.
- **Workspace storage:** each project is one `workspace_projects` row and its
  folder/file tree is stored as an adjacency list in `workspace_files`
  (`parent_id`). Folder rows carry no content or language, tree listings omit
  file content, and a file's code is fetched only when it is opened. API caps
  keep usage small: 50 projects per user, 500 nodes per project, and 200,000
  characters per file.

```mermaid
flowchart LR
    Browser["Browser (never reads the DB)"] -->|"JSON /api"| Flask["Flask backend"]
    Flask -->|"service_role key"| PostgREST["Supabase PostgREST"]
    PostgREST --> Postgres["PostgreSQL tables"]
    Anon["anon + authenticated"] -.->|"RLS: deny all"| Postgres
```

## Relationships

```mermaid
erDiagram
    accounts ||--o| authentication : "verifies (user_id)"
    accounts ||--o{ logins : "logs (user_id)"
    accounts ||--o{ signups : "logs (user_id)"
    accounts ||--o{ account_ip_addresses : "seen at (user_id)"
    ip ||--o{ account_ip_addresses : "linked by (ip_id)"
    accounts ||--o{ contact : "sends (user_id, nullable)"
    accounts ||--o{ festre_voice : "owns (user_id)"
    accounts ||--o{ notes : "owns (user_id)"
    note_data ||--o| notes : "timestamps (note_id)"
    accounts ||--o{ build_files : "owns (user_id)"
    accounts ||--o{ pipeline_files : "owns (user_id)"
    accounts ||--o{ workspace_projects : "owns (user_id)"
    accounts ||--o{ workspace_files : "owns (user_id)"
    workspace_projects ||--o{ workspace_files : "contains (project_id)"
    workspace_files ||--o{ workspace_files : "parent of (parent_id)"
    accounts ||--o{ world_actions : "runs (user_id)"
    build_files ||--o{ world_actions : "referenced by (build_id)"
```

### Foreign key reference

Every foreign-key column is named to match the column it references (for
example `user_id` → `accounts.user_id`, `build_id` → `build_files.build_id`).
The single exception is `workspace_files.parent_id`, a self-reference to
`workspace_files.file_id` that keeps the conventional `parent_id` name.

| Referencing table | Column | Referenced table | Referenced column | On delete |
|---|---|---|---|---|
| `authentication` | `user_id` | `accounts` | `user_id` | cascade |
| `logins` | `user_id` | `accounts` | `user_id` | cascade |
| `signups` | `user_id` | `accounts` | `user_id` | cascade |
| `account_ip_addresses` | `ip_id` | `ip` | `ip_id` | cascade |
| `account_ip_addresses` | `user_id` | `accounts` | `user_id` | cascade |
| `contact` | `user_id` | `accounts` | `user_id` | set null |
| `"Festre Voice"` | `user_id` | `accounts` | `user_id` | cascade |
| `notes` | `note_id` | `note_data` | `note_id` | cascade |
| `notes` | `user_id` | `accounts` | `user_id` | cascade |
| `build_files` | `user_id` | `accounts` | `user_id` | cascade |
| `pipeline_files` | `user_id` | `accounts` | `user_id` | cascade |
| `workspace_projects` | `user_id` | `accounts` | `user_id` | cascade |
| `workspace_files` | `project_id` | `workspace_projects` | `project_id` | cascade |
| `workspace_files` | `user_id` | `accounts` | `user_id` | cascade |
| `workspace_files` | `parent_id` | `workspace_files` | `file_id` | cascade |
| `world_actions` | `user_id` | `accounts` | `user_id` | cascade |
| `world_actions` | `build_id` | `build_files` | `build_id` | set null |

`festre_voice` is the table currently created as `"Festre Voice"` in Supabase
(quoted, with a space) for compatibility with `voice_route.py`.

---

## Table `accounts`

Main table holding user accounts and login credentials.

| Column | Type | Null | Default | Constraints / References |
|---|---|---|---|---|
| `user_id` | `uuid` | no | `gen_random_uuid()` | **Primary key** |
| `account_email` | `text` | no | | Unique; stored lowercase by the app |
| `account_username` | `text` | no | | Unique |
| `account_password` | `text` | no | | Werkzeug password hash only |
| `account_created_at` | `timestamptz` | no | `now()` | |

## Table `authentication`

Email verification state and one-time code metadata, one row per account.

| Column | Type | Null | Default | Constraints / References |
|---|---|---|---|---|
| `auth_id` | `uuid` | no | `gen_random_uuid()` | **Primary key** |
| `user_id` | `uuid` | no | | **Unique**, references `accounts(user_id)` `on delete cascade` |
| `authenticated` | `bool` | no | `false` | |
| `authenticated_at` | `timestamptz` | yes | | |
| `authentication_code` | `int4` | yes | | One-time code, cleared after verification |
| `auth_code_created_at` | `timestamptz` | yes | | |
| `auth_code_expires_at` | `timestamptz` | yes | | |
| `auth_code_expired` | `bool` | no | `false` | |

## Table `logins`

Successful login history per account.

| Column | Type | Null | Default | Constraints / References |
|---|---|---|---|---|
| `login_id` | `uuid` | no | `gen_random_uuid()` | **Primary key** |
| `user_id` | `uuid` | no | | References `accounts(user_id)` `on delete cascade` |
| `logged_in_at` | `timestamptz` | no | `now()` | |
| `login_attempts` | `int2` | no | `1` | `check (login_attempts >= 0)` |

**Indexes:** `logins_user_time_idx (user_id, logged_in_at desc)`.

## Table `signups`

Signup history per account.

| Column | Type | Null | Default | Constraints / References |
|---|---|---|---|---|
| `signup_id` | `uuid` | no | `gen_random_uuid()` | **Primary key** |
| `user_id` | `uuid` | no | | References `accounts(user_id)` `on delete cascade` |
| `signed_up_at` | `timestamptz` | no | `now()` | |
| `signup_attempts` | `int2` | no | `1` | `check (signup_attempts >= 0)` |
| `successful_signup` | `bool` | no | `false` | |

**Indexes:** `signups_user_time_idx (user_id, signed_up_at desc)`.

## Table `ip`

Hashed IP addresses used to link accounts seen on the same network.

| Column | Type | Null | Default | Constraints / References |
|---|---|---|---|---|
| `ip_id` | `uuid` | no | `gen_random_uuid()` | **Primary key** |
| `ip_address` | `text` | no | | Unique (HMAC hash of the IP) |

## Table `account_ip_addresses`

Junction table connecting accounts to hashed IP addresses.

| Column | Type | Null | Default | Constraints / References |
|---|---|---|---|---|
| `ip_id` | `uuid` | no | | References `ip(ip_id)` `on delete cascade`; **PK (composite)** |
| `user_id` | `uuid` | no | | References `accounts(user_id)` `on delete cascade`; **PK (composite)** |
| `last_seen_at` | `timestamptz` | no | `now()` | |

**Primary key:** `(ip_id, user_id)`.
**Indexes:** `account_ip_addresses_user_idx (user_id)`.

## Table `contact`

Messages sent from the contact page. `user_id` stays nullable so guests can
write in; messages survive account deletion.

| Column | Type | Null | Default | Constraints / References |
|---|---|---|---|---|
| `contact_id` | `uuid` | no | `gen_random_uuid()` | **Primary key** |
| `contact_subject` | `text` | no | | |
| `contact_message` | `text` | no | | |
| `contact_created_at` | `timestamptz` | no | `now()` | |
| `contact_email` | `text` | yes | | Optional reply address |
| `user_id` | `uuid` | yes | | References `accounts(user_id)` `on delete set null` |

**Indexes:** `contact_created_idx (contact_created_at desc)`,
`contact_user_idx (user_id)`.

## Table `"Festre Voice"`

Legacy voice recordings stored in Supabase Storage, with metadata here.

| Column | Type | Null | Default | Constraints / References |
|---|---|---|---|---|
| `voice_id` | `uuid` | no | `gen_random_uuid()` | **Primary key** |
| `user_id` | `uuid` | no | | References `accounts(user_id)` `on delete cascade` |
| `voice_recording_length_seconds` | `int4` | yes | | `check (... is null or ... >= 0)` |
| `voice_author` | `text` | yes | | |
| `voice_title` | `text` | yes | | |
| `voice_description` | `text` | yes | | |
| `voice_file_path` | `text` | yes | | Object path in `Festre Audio Files` |
| `uploaded_at` | `timestamptz` | no | `now()` | |

**Indexes:** `festre_voice_user_uploaded_idx (user_id, uploaded_at desc)`.

## Table `note_data`

Timing metadata for a note, one row per note (parent of `notes` by `note_id`).

| Column | Type | Null | Default | Constraints / References |
|---|---|---|---|---|
| `note_id` | `uuid` | no | | **Primary key** |
| `note_created_at` | `timestamptz` | no | `now()` | |
| `note_edited_at` | `timestamptz` | yes | | |

## Table `notes`

User notes. The legacy `note_data` text column was removed; timestamps live in
the `note_data` table.

| Column | Type | Null | Default | Constraints / References |
|---|---|---|---|---|
| `note_id` | `uuid` | no | | **Primary key**; references `note_data(note_id)` `on delete cascade` |
| `user_id` | `uuid` | no | | References `accounts(user_id)` `on delete cascade` |
| `note_author` | `text` | yes | | |
| `note_title` | `text` | no | | `check (char_length(note_title) <= 200)` |
| `note_description` | `text` | yes | | `check (char_length(note_description) <= 500)` |
| `note_content` | `text` | yes | | `check (char_length(note_content) <= 50000)` |

**Constraints:** `unique (user_id, note_title)` — duplicate titles per account
are rejected and handled by `notes_route.py`.
**Indexes:** `notes_user_idx (user_id)`.

## Table `build_files`

Named markdown instruction files for the Build tool.

| Column | Type | Null | Default | Constraints / References |
|---|---|---|---|---|
| `build_id` | `uuid` | no | `gen_random_uuid()` | **Primary key** |
| `user_id` | `uuid` | no | | References `accounts(user_id)` `on delete cascade` |
| `build_name` | `text` | no | | `check (char_length(build_name) <= 120)` |
| `build_description` | `text` | yes | | `check (char_length(build_description) <= 500)` |
| `build_markdown` | `text` | no | | `check (char_length(build_markdown) <= 12000)` |
| `build_created_at` | `timestamptz` | no | `now()` | |
| `build_updated_at` | `timestamptz` | no | `now()` | Maintained by `touch_updated_at()` trigger |

**Indexes:** `build_files_user_updated_idx (user_id, build_updated_at desc)`.

## Table `pipeline_files`

Markdown pipeline documents generated from voice recordings for the Pipelines
tool. Stores markdown only — never audio.

| Column | Type | Null | Default | Constraints / References |
|---|---|---|---|---|
| `pipeline_id` | `uuid` | no | `gen_random_uuid()` | **Primary key** |
| `user_id` | `uuid` | no | | References `accounts(user_id)` `on delete cascade` |
| `pipeline_title` | `text` | no | | `check (char_length(pipeline_title) <= 120)` |
| `pipeline_description` | `text` | yes | | `check (char_length(pipeline_description) <= 500)` |
| `pipeline_markdown` | `text` | no | | `check (char_length(pipeline_markdown) <= 20000)` |
| `pipeline_created_at` | `timestamptz` | no | `now()` | |
| `pipeline_updated_at` | `timestamptz` | no | `now()` | Maintained by `touch_updated_at()` trigger |

**Indexes:** `pipeline_files_user_updated_idx (user_id, pipeline_updated_at desc)`.

## Table `workspace_projects`

VS Code-style coding projects for the Workspace tool. One lightweight row per
project; the files live in `workspace_files` so a project row stays tiny until
its tree is opened.

| Column | Type | Null | Default | Constraints / References |
|---|---|---|---|---|
| `project_id` | `uuid` | no | `gen_random_uuid()` | **Primary key** |
| `user_id` | `uuid` | no | | References `accounts(user_id)` `on delete cascade` |
| `project_name` | `text` | no | | `check (char_length(project_name) <= 120)` |
| `project_description` | `text` | yes | | `check (char_length(project_description) <= 500)` |
| `project_created_at` | `timestamptz` | no | `now()` | |
| `project_updated_at` | `timestamptz` | no | `now()` | Maintained by `touch_updated_at()` trigger; bumped on file changes |

**Constraints:** `unique (user_id, project_name)` — duplicate project names per
account are rejected and handled by `workspace_route.py`.
**Indexes:** `workspace_projects_user_updated_idx (user_id, project_updated_at desc)`.

## Table `workspace_files`

Folder and file tree for each workspace project, stored as an adjacency list so
storage stays compact. `parent_id` is `null` for items at the project root.

- Folders store `file_content = ''` and `file_language = null`.
- File content is stored once on the file row, normalised to LF line endings.
- `GET /api/workspace/projects/<project_id>` returns metadata only (never
  `file_content`); `GET /api/workspace/files/<file_id>` is the only endpoint
  that returns code, so opening a project transfers almost nothing.
- Deleting a folder cascades to its children through `parent_id`; deleting a
  project cascades to its tree through `project_id`.

| Column | Type | Null | Default | Constraints / References |
|---|---|---|---|---|
| `file_id` | `uuid` | no | `gen_random_uuid()` | **Primary key** |
| `project_id` | `uuid` | no | | References `workspace_projects(project_id)` `on delete cascade` |
| `user_id` | `uuid` | no | | References `accounts(user_id)` `on delete cascade` |
| `parent_id` | `uuid` | yes | | References `workspace_files(file_id)` `on delete cascade`; `null` = project root |
| `file_name` | `text` | no | | `check (char_length(file_name) <= 120)`; no slashes/control characters |
| `file_kind` | `text` | no | `'file'` | `check (file_kind in ('file', 'folder'))` |
| `file_language` | `text` | yes | | `check (file_language is null or char_length(file_language) <= 40)`; `null` for folders |
| `file_content` | `text` | no | `''` | `check (char_length(file_content) <= 200000)`; always `''` for folders |
| `file_created_at` | `timestamptz` | no | `now()` | |
| `file_updated_at` | `timestamptz` | no | `now()` | Maintained by `touch_updated_at()` trigger |

**Constraints:** Unique sibling names per parent via the expression index below;
the `coalesce` is required because plain `unique` allows duplicate `null`
parents at the project root.
**Indexes:**
- `workspace_files_sibling_name_idx (project_id, (coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid)), file_name)` **unique**
- `workspace_files_project_idx (project_id, file_created_at)`
- `workspace_files_parent_idx (parent_id)`
- `workspace_files_user_idx (user_id)`

**Storage caps enforced by `workspace_route.py`:** 50 projects per user, 500
nodes per project, 200,000 characters per file.

## Table `world_actions`

AI action history shown on the World page.

| Column | Type | Null | Default | Constraints / References |
|---|---|---|---|---|
| `action_id` | `uuid` | no | `gen_random_uuid()` | **Primary key** |
| `user_id` | `uuid` | no | | References `accounts(user_id)` `on delete cascade` |
| `action_name` | `text` | no | | |
| `build_id` | `uuid` | yes | | References `build_files(build_id)` `on delete set null` |
| `action_status` | `text` | no | `'running'` | `check (action_status in ('running', 'completed', 'failed'))` |
| `action_started_at` | `timestamptz` | no | `now()` | |
| `action_completed_at` | `timestamptz` | yes | | |
| `action_duration_ms` | `int4` | yes | | `check (action_duration_ms is null or action_duration_ms >= 0)` |
| `action_error` | `text` | yes | | |

**Indexes:**
- `world_actions_user_started_idx (user_id, action_started_at desc)`
- `world_actions_running_idx (user_id) where action_status = 'running'`
- `world_actions_build_idx (build_id)`

---

## Row Level Security

All database access happens in Flask with the server-only secret key, which
acts as `service_role` and bypasses RLS. The publishable key must never be used
for direct table access, so every table is locked down with an explicit
deny-all policy for `anon` and `authenticated`.

```sql
alter table public.accounts             enable row level security;
alter table public.authentication       enable row level security;
alter table public.logins               enable row level security;
alter table public.signups              enable row level security;
alter table public.ip                   enable row level security;
alter table public.account_ip_addresses enable row level security;
alter table public.contact              enable row level security;
alter table public."Festre Voice"       enable row level security;
alter table public.note_data            enable row level security;
alter table public.notes                enable row level security;
alter table public.build_files          enable row level security;
alter table public.pipeline_files       enable row level security;
alter table public.workspace_projects   enable row level security;
alter table public.workspace_files      enable row level security;
alter table public.world_actions        enable row level security;

create policy "festre_server_only" on public.accounts
  for all to anon, authenticated using (false) with check (false);
create policy "festre_server_only" on public.authentication
  for all to anon, authenticated using (false) with check (false);
create policy "festre_server_only" on public.logins
  for all to anon, authenticated using (false) with check (false);
create policy "festre_server_only" on public.signups
  for all to anon, authenticated using (false) with check (false);
create policy "festre_server_only" on public.ip
  for all to anon, authenticated using (false) with check (false);
create policy "festre_server_only" on public.account_ip_addresses
  for all to anon, authenticated using (false) with check (false);
create policy "festre_server_only" on public.contact
  for all to anon, authenticated using (false) with check (false);
create policy "festre_server_only" on public."Festre Voice"
  for all to anon, authenticated using (false) with check (false);
create policy "festre_server_only" on public.note_data
  for all to anon, authenticated using (false) with check (false);
create policy "festre_server_only" on public.notes
  for all to anon, authenticated using (false) with check (false);
create policy "festre_server_only" on public.build_files
  for all to anon, authenticated using (false) with check (false);
create policy "festre_server_only" on public.pipeline_files
  for all to anon, authenticated using (false) with check (false);
create policy "festre_server_only" on public.workspace_projects
  for all to anon, authenticated using (false) with check (false);
create policy "festre_server_only" on public.workspace_files
  for all to anon, authenticated using (false) with check (false);
create policy "festre_server_only" on public.world_actions
  for all to anon, authenticated using (false) with check (false);
```

If browser-side Supabase Auth access is ever added, map Festre accounts to
`auth.uid()` and add owner policies such as
`using ((select auth.uid()) = user_id)` for `select`, `insert`, `update`, and
`delete`. Do not add those policies while `user_id` is a Festre `accounts` id
rather than a Supabase Auth id.

The `Festre Audio Files` Storage bucket must stay private; the API hands out
short-lived signed URLs instead of public object URLs.

---

## Triggers

All update-tracked tables share one trigger function:

```sql
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  if tg_table_name = 'build_files' then
    new.build_updated_at := now();
  elsif tg_table_name = 'pipeline_files' then
    new.pipeline_updated_at := now();
  elsif tg_table_name = 'workspace_projects' then
    new.project_updated_at := now();
  elsif tg_table_name = 'workspace_files' then
    new.file_updated_at := now();
  end if;
  return new;
end;
$$;
```

Apply it to `build_files`, `pipeline_files`, `workspace_projects`, and
`workspace_files`:

```sql
create trigger build_files_touch_updated_at
  before update on public.build_files
  for each row execute function public.touch_updated_at();

create trigger pipeline_files_touch_updated_at
  before update on public.pipeline_files
  for each row execute function public.touch_updated_at();

create trigger workspace_projects_touch_updated_at
  before update on public.workspace_projects
  for each row execute function public.touch_updated_at();

create trigger workspace_files_touch_updated_at
  before update on public.workspace_files
  for each row execute function public.touch_updated_at();
```

---

## Dashboard-managed triggers

The live database also contains two objects that were added directly in the
Supabase SQL editor (not by the Setup SQL below) and are kept for
compatibility. They are documented here so `schema.md` matches the live
database exactly.

### `record_account_signup` (trigger)

A `security definer` trigger that guarantees a matching `signups` history row
exists whenever a new `accounts` row is inserted — a database-level backstop to
the signup tracking the backend also performs.

```sql
create or replace function public.record_account_signup()
returns trigger
language plpgsql
security definer
set search_path to public
as $$
begin
  if not exists (
    select 1 from public.signups where user_id = new.user_id
  ) then
    insert into public.signups (
      user_id,
      signed_up_at,
      signup_attempts,
      successful_signup
    )
    values (new.user_id, now(), 1, true);
  end if;
  return new;
end;
$$;

create trigger record_account_signup
  after insert on public.accounts
  for each row execute function public.record_account_signup();
```

### `rls_auto_enable` (event trigger helper)

An event-trigger function that automatically enables row-level security on
newly created tables in the `public` schema. It is intended to be wired with a
`ddl_command_end` event trigger.

```sql
create or replace function public.rls_auto_enable()
returns event_trigger
language plpgsql
security definer
set search_path to pg_catalog
as $$
declare
  cmd record;
  tbl name;
begin
  for cmd in
    select *
    from pg_event_trigger_ddl_commands()
    where command_tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      and object_type in ('table', 'partitioned table')
  loop
    if cmd.schema_name is not null
       and cmd.schema_name in ('public')
       and cmd.schema_name not in ('pg_catalog', 'information_schema')
       and cmd.schema_name not like 'pg_toast%'
       and cmd.schema_name not like 'pg_temp%'
    then
      begin
        select c.relname into tbl from pg_catalog.pg_class c where c.oid = cmd.objid;
        execute format('alter table if exists %I.%I enable row level security', cmd.schema_name, tbl);
        raise log 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      exception
        when others then
          raise log 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      end;
    else
      raise log 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
    end if;
  end loop;
end;
$$;
```

---

## Setup SQL

Run this entire block in the Supabase SQL Editor to create the complete,
up-to-date schema in one step: tables and indexes, the `updated_at`
trigger, row-level security, and the `service_role` grants the Flask
backend needs. The script is idempotent, so it is safe to re-run. The
triggers and policies documented in the sections above are included here,
so this is the only block you need to run.

```sql
create extension if not exists pgcrypto;

-- accounts -------------------------------------------------------------------
create table if not exists public.accounts (
  user_id            uuid primary key default gen_random_uuid(),
  account_email      text not null unique,
  account_username   text not null unique,
  account_password   text not null,
  account_created_at timestamptz not null default now()
);

-- authentication -------------------------------------------------------------
create table if not exists public.authentication (
  auth_id              uuid primary key default gen_random_uuid(),
  user_id              uuid not null unique
                       references public.accounts (user_id) on delete cascade,
  authenticated        boolean not null default false,
  authenticated_at     timestamptz,
  authentication_code  int4,
  auth_code_created_at timestamptz,
  auth_code_expires_at timestamptz,
  auth_code_expired    boolean not null default false
);

-- login / signup tracking ----------------------------------------------------
create table if not exists public.logins (
  login_id       uuid primary key default gen_random_uuid(),
  user_id        uuid not null
                 references public.accounts (user_id) on delete cascade,
  logged_in_at   timestamptz not null default now(),
  login_attempts int2 not null default 1 check (login_attempts >= 0)
);

create index if not exists logins_user_time_idx
  on public.logins (user_id, logged_in_at desc);

create table if not exists public.signups (
  signup_id         uuid primary key default gen_random_uuid(),
  user_id           uuid not null
                    references public.accounts (user_id) on delete cascade,
  signed_up_at      timestamptz not null default now(),
  signup_attempts   int2 not null default 1 check (signup_attempts >= 0),
  successful_signup boolean not null default false
);

create index if not exists signups_user_time_idx
  on public.signups (user_id, signed_up_at desc);

-- ip tracking ----------------------------------------------------------------
create table if not exists public.ip (
  ip_id      uuid primary key default gen_random_uuid(),
  ip_address text not null unique
);

create table if not exists public.account_ip_addresses (
  ip_id        uuid not null references public.ip (ip_id) on delete cascade,
  user_id      uuid not null
               references public.accounts (user_id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  primary key (ip_id, user_id)
);

create index if not exists account_ip_addresses_user_idx
  on public.account_ip_addresses (user_id);

-- contact --------------------------------------------------------------------
create table if not exists public.contact (
  contact_id         uuid primary key default gen_random_uuid(),
  contact_subject    text not null,
  contact_message    text not null,
  contact_created_at timestamptz not null default now(),
  contact_email      text,
  user_id            uuid references public.accounts (user_id) on delete set null
);

create index if not exists contact_created_idx
  on public.contact (contact_created_at desc);

create index if not exists contact_user_idx
  on public.contact (user_id);

-- Festre Voice (kept quoted for voice_route.py compatibility) ----------------
create table if not exists public."Festre Voice" (
  voice_id                       uuid primary key default gen_random_uuid(),
  user_id                        uuid not null
                                 references public.accounts (user_id) on delete cascade,
  voice_recording_length_seconds int4
                                 check (voice_recording_length_seconds is null
                                        or voice_recording_length_seconds >= 0),
  voice_author                   text,
  voice_title                    text,
  voice_description              text,
  voice_file_path                text,
  uploaded_at                    timestamptz not null default now()
);

create index if not exists festre_voice_user_uploaded_idx
  on public."Festre Voice" (user_id, uploaded_at desc);

-- notes + note_data ----------------------------------------------------------
create table if not exists public.note_data (
  note_id         uuid primary key,
  note_created_at timestamptz not null default now(),
  note_edited_at  timestamptz
);

create table if not exists public.notes (
  note_id          uuid primary key
                   references public.note_data (note_id) on delete cascade,
  user_id          uuid not null
                   references public.accounts (user_id) on delete cascade,
  note_author      text,
  note_title       text not null check (char_length(note_title) <= 200),
  note_description text check (char_length(note_description) <= 500),
  note_content     text check (char_length(note_content) <= 50000),
  unique (user_id, note_title)
);

create index if not exists notes_user_idx on public.notes (user_id);

-- build_files ----------------------------------------------------------------
create table if not exists public.build_files (
  build_id          uuid primary key default gen_random_uuid(),
  user_id           uuid not null
                    references public.accounts (user_id) on delete cascade,
  build_name        text not null check (char_length(build_name) <= 120),
  build_description text check (char_length(build_description) <= 500),
  build_markdown    text not null check (char_length(build_markdown) <= 12000),
  build_created_at  timestamptz not null default now(),
  build_updated_at  timestamptz not null default now()
);

create index if not exists build_files_user_updated_idx
  on public.build_files (user_id, build_updated_at desc);

-- pipeline_files -------------------------------------------------------------
create table if not exists public.pipeline_files (
  pipeline_id          uuid primary key default gen_random_uuid(),
  user_id              uuid not null
                       references public.accounts (user_id) on delete cascade,
  pipeline_title       text not null check (char_length(pipeline_title) <= 120),
  pipeline_description text check (char_length(pipeline_description) <= 500),
  pipeline_markdown    text not null check (char_length(pipeline_markdown) <= 20000),
  pipeline_created_at  timestamptz not null default now(),
  pipeline_updated_at  timestamptz not null default now()
);

create index if not exists pipeline_files_user_updated_idx
  on public.pipeline_files (user_id, pipeline_updated_at desc);

-- workspace_projects / workspace_files ---------------------------------------
create table if not exists public.workspace_projects (
  project_id          uuid primary key default gen_random_uuid(),
  user_id             uuid not null
                      references public.accounts (user_id) on delete cascade,
  project_name        text not null check (char_length(project_name) <= 120),
  project_description text check (char_length(project_description) <= 500),
  project_created_at  timestamptz not null default now(),
  project_updated_at  timestamptz not null default now(),
  unique (user_id, project_name)
);

create index if not exists workspace_projects_user_updated_idx
  on public.workspace_projects (user_id, project_updated_at desc);

create table if not exists public.workspace_files (
  file_id         uuid primary key default gen_random_uuid(),
  project_id      uuid not null
                  references public.workspace_projects (project_id) on delete cascade,
  user_id         uuid not null
                  references public.accounts (user_id) on delete cascade,
  parent_id       uuid
                  references public.workspace_files (file_id) on delete cascade,
  file_name       text not null check (char_length(file_name) <= 120),
  file_kind       text not null default 'file'
                  check (file_kind in ('file', 'folder')),
  file_language   text
                  check (file_language is null or char_length(file_language) <= 40),
  file_content    text not null default ''
                  check (char_length(file_content) <= 200000),
  file_created_at timestamptz not null default now(),
  file_updated_at timestamptz not null default now()
);

create unique index if not exists workspace_files_sibling_name_idx
  on public.workspace_files (
    project_id,
    (coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid)),
    file_name
  );

create index if not exists workspace_files_project_idx
  on public.workspace_files (project_id, file_created_at);

create index if not exists workspace_files_parent_idx
  on public.workspace_files (parent_id);

create index if not exists workspace_files_user_idx
  on public.workspace_files (user_id);

-- world_actions --------------------------------------------------------------
create table if not exists public.world_actions (
  action_id           uuid primary key default gen_random_uuid(),
  user_id             uuid not null
                      references public.accounts (user_id) on delete cascade,
  action_name         text not null,
  build_id            uuid
                      references public.build_files (build_id) on delete set null,
  action_status       text not null default 'running'
                      check (action_status in ('running', 'completed', 'failed')),
  action_started_at   timestamptz not null default now(),
  action_completed_at timestamptz,
  action_duration_ms  int4
                      check (action_duration_ms is null or action_duration_ms >= 0),
  action_error        text
);

create index if not exists world_actions_user_started_idx
  on public.world_actions (user_id, action_started_at desc);

create index if not exists world_actions_running_idx
  on public.world_actions (user_id)
  where action_status = 'running';

create index if not exists world_actions_build_idx
  on public.world_actions (build_id);

-- updated-at trigger ---------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  if tg_table_name = 'build_files' then
    new.build_updated_at := now();
  elsif tg_table_name = 'pipeline_files' then
    new.pipeline_updated_at := now();
  elsif tg_table_name = 'workspace_projects' then
    new.project_updated_at := now();
  elsif tg_table_name = 'workspace_files' then
    new.file_updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists build_files_touch_updated_at on public.build_files;
create trigger build_files_touch_updated_at
  before update on public.build_files
  for each row execute function public.touch_updated_at();

drop trigger if exists pipeline_files_touch_updated_at on public.pipeline_files;
create trigger pipeline_files_touch_updated_at
  before update on public.pipeline_files
  for each row execute function public.touch_updated_at();

drop trigger if exists workspace_projects_touch_updated_at on public.workspace_projects;
create trigger workspace_projects_touch_updated_at
  before update on public.workspace_projects
  for each row execute function public.touch_updated_at();

drop trigger if exists workspace_files_touch_updated_at on public.workspace_files;
create trigger workspace_files_touch_updated_at
  before update on public.workspace_files
  for each row execute function public.touch_updated_at();

-- row level security (deny anon/authenticated; Flask uses service_role) ------
alter table public.accounts             enable row level security;
alter table public.authentication       enable row level security;
alter table public.logins               enable row level security;
alter table public.signups              enable row level security;
alter table public.ip                   enable row level security;
alter table public.account_ip_addresses enable row level security;
alter table public.contact              enable row level security;
alter table public."Festre Voice"       enable row level security;
alter table public.note_data            enable row level security;
alter table public.notes                enable row level security;
alter table public.build_files          enable row level security;
alter table public.pipeline_files       enable row level security;
alter table public.workspace_projects   enable row level security;
alter table public.workspace_files      enable row level security;
alter table public.world_actions        enable row level security;

drop policy if exists "festre_server_only" on public.accounts;
create policy "festre_server_only" on public.accounts
  for all to anon, authenticated using (false) with check (false);
drop policy if exists "festre_server_only" on public.authentication;
create policy "festre_server_only" on public.authentication
  for all to anon, authenticated using (false) with check (false);
drop policy if exists "festre_server_only" on public.logins;
create policy "festre_server_only" on public.logins
  for all to anon, authenticated using (false) with check (false);
drop policy if exists "festre_server_only" on public.signups;
create policy "festre_server_only" on public.signups
  for all to anon, authenticated using (false) with check (false);
drop policy if exists "festre_server_only" on public.ip;
create policy "festre_server_only" on public.ip
  for all to anon, authenticated using (false) with check (false);
drop policy if exists "festre_server_only" on public.account_ip_addresses;
create policy "festre_server_only" on public.account_ip_addresses
  for all to anon, authenticated using (false) with check (false);
drop policy if exists "festre_server_only" on public.contact;
create policy "festre_server_only" on public.contact
  for all to anon, authenticated using (false) with check (false);
drop policy if exists "festre_server_only" on public."Festre Voice";
create policy "festre_server_only" on public."Festre Voice"
  for all to anon, authenticated using (false) with check (false);
drop policy if exists "festre_server_only" on public.note_data;
create policy "festre_server_only" on public.note_data
  for all to anon, authenticated using (false) with check (false);
drop policy if exists "festre_server_only" on public.notes;
create policy "festre_server_only" on public.notes
  for all to anon, authenticated using (false) with check (false);
drop policy if exists "festre_server_only" on public.build_files;
create policy "festre_server_only" on public.build_files
  for all to anon, authenticated using (false) with check (false);
drop policy if exists "festre_server_only" on public.pipeline_files;
create policy "festre_server_only" on public.pipeline_files
  for all to anon, authenticated using (false) with check (false);
drop policy if exists "festre_server_only" on public.workspace_projects;
create policy "festre_server_only" on public.workspace_projects
  for all to anon, authenticated using (false) with check (false);
drop policy if exists "festre_server_only" on public.workspace_files;
create policy "festre_server_only" on public.workspace_files
  for all to anon, authenticated using (false) with check (false);
drop policy if exists "festre_server_only" on public.world_actions;
create policy "festre_server_only" on public.world_actions
  for all to anon, authenticated using (false) with check (false);

-- service_role grants (Flask uses SUPABASE_SECRET_KEY / service_role) ---------
grant usage on schema public to service_role;

grant select, insert, update, delete on public.accounts to service_role;
grant select, insert, update, delete on public.authentication to service_role;
grant select, insert, update, delete on public.logins to service_role;
grant select, insert, update, delete on public.signups to service_role;
grant select, insert, update, delete on public.ip to service_role;
grant select, insert, update, delete on public.account_ip_addresses to service_role;
grant select, insert, update, delete on public.contact to service_role;
grant select, insert, update, delete on public."Festre Voice" to service_role;
grant select, insert, update, delete on public.note_data to service_role;
grant select, insert, update, delete on public.notes to service_role;
grant select, insert, update, delete on public.build_files to service_role;
grant select, insert, update, delete on public.pipeline_files to service_role;
grant select, insert, update, delete on public.workspace_projects to service_role;
grant select, insert, update, delete on public.workspace_files to service_role;
grant select, insert, update, delete on public.world_actions to service_role;
```
