-- Rename world_actions.action_build_id -> build_id so the foreign key matches
-- build_files.build_id (consistent with the user_id / project_id convention).
alter table public.world_actions
  rename column action_build_id to build_id;
