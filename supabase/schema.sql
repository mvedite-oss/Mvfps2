create table if not exists public.game_versions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  version text not null check (char_length(btrim(version)) between 1 and 40),
  game_path text not null unique,
  game_filename text not null,
  game_size bigint not null check (game_size > 0),
  tutorial_path text not null unique,
  tutorial_filename text not null,
  tutorial_size bigint not null check (tutorial_size > 0),
  created_at timestamptz not null default now(),
  unique (name, version)
);

create table if not exists public.mvfps_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.game_versions enable row level security;
alter table public.mvfps_admins enable row level security;

drop policy if exists "Anyone can view game versions" on public.game_versions;
create policy "Anyone can view game versions"
  on public.game_versions for select
  to anon, authenticated
  using (true);

drop policy if exists "Admins can publish game versions" on public.game_versions;
create policy "Admins can publish game versions"
  on public.game_versions for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.mvfps_admins
      where mvfps_admins.user_id = (select auth.uid())
    )
  );

drop policy if exists "Admins can view their own access" on public.mvfps_admins;
create policy "Admins can view their own access"
  on public.mvfps_admins for select
  to authenticated
  using (user_id = (select auth.uid()));

grant select on public.game_versions to anon, authenticated;
grant insert on public.game_versions to authenticated;
grant select on public.mvfps_admins to authenticated;

insert into storage.buckets (id, name, public, file_size_limit)
values
  ('game-files', 'game-files', true, 1073741824),
  ('tutorial-videos', 'tutorial-videos', true, 524288000)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit;

drop policy if exists "Anyone can view game files" on storage.objects;
create policy "Anyone can view game files"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id in ('game-files', 'tutorial-videos'));

drop policy if exists "Admins can upload MV FPS files" on storage.objects;
create policy "Admins can upload MV FPS files"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id in ('game-files', 'tutorial-videos')
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.mvfps_admins
      where mvfps_admins.user_id = (select auth.uid())
    )
  );

drop policy if exists "Admins can remove MV FPS files" on storage.objects;
create policy "Admins can remove MV FPS files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id in ('game-files', 'tutorial-videos')
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.mvfps_admins
      where mvfps_admins.user_id = (select auth.uid())
    )
  );
