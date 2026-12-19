-- Add the Workspace tables that are missing from the production database.
-- Idempotent: safe to re-run.

-- workspace_projects ---------------------------------------------------------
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

-- workspace_files ------------------------------------------------------------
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

-- Extend the shared updated-at trigger to cover the Workspace tables ---------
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

drop trigger if exists workspace_projects_touch_updated_at on public.workspace_projects;
create trigger workspace_projects_touch_updated_at
  before update on public.workspace_projects
  for each row execute function public.touch_updated_at();

drop trigger if exists workspace_files_touch_updated_at on public.workspace_files;
create trigger workspace_files_touch_updated_at
  before update on public.workspace_files
  for each row execute function public.touch_updated_at();

-- Row Level Security (deny anon/authenticated; Flask uses service_role) ------
alter table public.workspace_projects enable row level security;
alter table public.workspace_files enable row level security;

drop policy if exists "festre_server_only" on public.workspace_projects;
create policy "festre_server_only" on public.workspace_projects
  for all to anon, authenticated using (false) with check (false);

drop policy if exists "festre_server_only" on public.workspace_files;
create policy "festre_server_only" on public.workspace_files
  for all to anon, authenticated using (false) with check (false);

-- service_role grants --------------------------------------------------------
grant select, insert, update, delete on public.workspace_projects to service_role;
grant select, insert, update, delete on public.workspace_files to service_role;
