-- Leagues for GDay: league -> season -> division -> weekly fixtures.
--
-- Run AFTER recently_deleted.sql and BEFORE sports.sql. Everyone logged in
-- can read these; only the GM can change them.
--
-- Rebuilt on 2026-12-29 from the live database, where it's already in
-- place. Only needed to set up a new database. Safe to run more than once.

create table if not exists leagues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 60),
  created_at timestamptz not null default now()
);

-- No start or end dates: a season starts with its first game and ends when
-- all its divisions are completed.
create table if not exists seasons (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references leagues(id) on delete cascade,
  name text not null check (name in ('Winter', 'Spring', 'Summer', 'Fall')),
  year integer not null check (year between 2020 and 2100),
  created_at timestamptz not null default now(),
  unique (league_id, name, year)
);

-- weekday: 0 is Sunday, 6 is Saturday.
create table if not exists divisions (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references seasons(id) on delete cascade,
  weekday integer not null check (weekday between 0 and 6),
  category text not null check (category in ('Mix', 'Men', 'Women')),
  level text not null check (char_length(trim(level)) between 1 and 30),
  time_slots text[] not null default '{}',
  field text,
  completed_at timestamptz,
  champion_team_id uuid references teams(id) on delete set null,
  champion_name text,
  created_at timestamptz not null default now(),
  unique (season_id, weekday, category, level)
);

create table if not exists division_teams (
  division_id uuid not null references divisions(id) on delete cascade,
  team_id uuid not null references teams(id) on delete cascade,
  primary key (division_id, team_id)
);

create table if not exists fixtures (
  id uuid primary key default gen_random_uuid(),
  division_id uuid not null references divisions(id) on delete cascade,
  week integer not null check (week >= 1),
  stage text not null default 'regular' check (stage in ('regular', 'playoffs', 'final')),
  kickoff_at timestamptz not null,
  field text,
  team_a_id uuid references teams(id) on delete set null,
  team_b_id uuid references teams(id) on delete set null,
  team_a_name text not null,
  team_b_name text not null,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'postponed', 'cancelled', 'forfeit_a', 'forfeit_b')),
  created_at timestamptz not null default now(),
  check (team_a_id is null or team_b_id is null or team_a_id <> team_b_id)
);

create index if not exists fixtures_division_idx on fixtures (division_id, week);
create index if not exists fixtures_kickoff_idx on fixtures (kickoff_at);

-- Links a game to its place in the schedule. Both are empty for friendlies.
alter table games add column if not exists fixture_id uuid references fixtures(id) on delete set null;
alter table games add column if not exists division_id uuid references divisions(id) on delete set null;
create index if not exists games_division_idx on games (division_id);

-- Only one person can track each fixture. Deleting the game frees it up.
create unique index if not exists games_one_per_fixture on games (fixture_id)
  where fixture_id is not null and deleted_at is null;

-- Access rules
alter table leagues enable row level security;
alter table seasons enable row level security;
alter table divisions enable row level security;
alter table division_teams enable row level security;
alter table fixtures enable row level security;

drop policy if exists "logged in can read leagues" on leagues;
create policy "logged in can read leagues" on leagues for select to authenticated using (true);
drop policy if exists "gm manages leagues" on leagues;
create policy "gm manages leagues" on leagues for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "logged in can read seasons" on seasons;
create policy "logged in can read seasons" on seasons for select to authenticated using (true);
drop policy if exists "gm manages seasons" on seasons;
create policy "gm manages seasons" on seasons for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "logged in can read divisions" on divisions;
create policy "logged in can read divisions" on divisions for select to authenticated using (true);
drop policy if exists "gm manages divisions" on divisions;
create policy "gm manages divisions" on divisions for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "logged in can read division_teams" on division_teams;
create policy "logged in can read division_teams" on division_teams for select to authenticated using (true);
drop policy if exists "gm manages division_teams" on division_teams;
create policy "gm manages division_teams" on division_teams for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "logged in can read fixtures" on fixtures;
create policy "logged in can read fixtures" on fixtures for select to authenticated using (true);
drop policy if exists "gm manages fixtures" on fixtures;
create policy "gm manages fixtures" on fixtures for all to authenticated using (is_admin()) with check (is_admin());

-- Fixtures between two moments, with team names, logos, labels and the
-- game's score if someone has started it. Runs with elevated access so
-- every tracker sees the whole schedule, but only when logged in.
create or replace function list_fixtures_between(p_from timestamptz, p_to timestamptz)
returns table (
  id uuid, division_id uuid, week integer, stage text, kickoff_at timestamptz, field text, status text,
  team_a_id uuid, team_b_id uuid, team_a_name text, team_b_name text, team_a_logo text, team_b_logo text,
  division_label text, league_name text, season_label text,
  game_id uuid, game_status text, game_score_a integer, game_score_b integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    f.id, f.division_id, f.week, f.stage, f.kickoff_at, f.field, f.status,
    f.team_a_id, f.team_b_id,
    coalesce(ta.name, f.team_a_name), coalesce(tb.name, f.team_b_name),
    ta.logo, tb.logo,
    (array['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'])[d.weekday + 1]
      || ' ' || d.category || ' ' || d.level,
    l.name,
    s.name || ' ' || s.year,
    g.id, g.status, g.score_a, g.score_b
  from fixtures f
  join divisions d on d.id = f.division_id
  join seasons s on s.id = d.season_id
  join leagues l on l.id = s.league_id
  left join teams ta on ta.id = f.team_a_id
  left join teams tb on tb.id = f.team_b_id
  left join games g on g.fixture_id = f.id and g.deleted_at is null
  where auth.uid() is not null
    and f.kickoff_at >= p_from
    and f.kickoff_at < p_to
  order by f.kickoff_at, d.weekday, f.field;
$$;

revoke all on function list_fixtures_between(timestamptz, timestamptz) from public;
grant execute on function list_fixtures_between(timestamptz, timestamptz) to authenticated;
