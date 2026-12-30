-- Beach volleyball for GDay. Run this AFTER sports.sql, and BEFORE the
-- app version with volleyball goes live. Football isn't affected.
-- Safe to run more than once.

-- format: an id from FORMATS in src/lib/volleyball.js.
-- set_scores: the points of each set, saved when the game ends, like
--   [{"A": 21, "B": 18}, {"A": 21, "B": 15}]
-- All three stay empty for football.
alter table games add column if not exists format text;
alter table games add column if not exists team_size integer;
alter table games add column if not exists set_scores jsonb;

-- A rally can be saved without knowing who made the play.
alter table plays alter column primary_number drop not null;

-- Share links also need the sport and format, to show the right screen.
-- Everything else is unchanged from recently_deleted.sql.
create or replace function get_shared_game(p_token text)
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'status', g.status,
    'sport', g.sport,
    'format', g.format,
    'teamAName', coalesce(ta.name, g.team_a_name, 'Team 1'),
    'teamBName', coalesce(tb.name, g.team_b_name, 'Team 2'),
    'teamALogo', ta.logo,
    'teamBLogo', tb.logo,
    'createdAt', g.created_at,
    'kickoffAt', coalesce(g.kickoff_at, g.created_at),
    'plays', coalesce((
      select json_agg(json_build_object(
        'id', p.id,
        'side', p.side,
        'type', p.type,
        'subType', p.sub_type,
        'primaryNumber', p.primary_number,
        'secondaryNumber', p.secondary_number,
        'points', p.points,
        'sequence', p.sequence
      ) order by p.sequence)
      from plays p
      where p.game_id = g.id and not p.is_undone
    ), '[]'::json)
  )
  from games g
  left join teams ta on ta.id = g.team_a_id
  left join teams tb on tb.id = g.team_b_id
  where p_token is not null
    and length(p_token) >= 32
    and g.share_token = p_token
    and g.deleted_at is null
    and g.status in ('active', 'pending_confirmation', 'confirmed');
$$;

revoke all on function get_shared_game(text) from public;
grant execute on function get_shared_game(text) to anon, authenticated;

-- Make the new columns available to the app right away.
notify pgrst, 'reload schema';
