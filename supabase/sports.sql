-- Splits the app by sport. Adds a `sport` column to teams, games and
-- leagues. Everything already saved becomes flag football.
--
-- Run this in the SQL Editor after your existing setup. It only adds
-- columns: nothing is deleted, and access rules don't change.
-- Safe to run more than once.

alter table teams add column if not exists sport text not null default 'flag_football';
alter table games add column if not exists sport text not null default 'flag_football';
alter table leagues add column if not exists sport text not null default 'flag_football';

-- Only sports the app knows about (same ids as src/lib/sports.js).
alter table teams drop constraint if exists teams_sport_check;
alter table teams add constraint teams_sport_check check (sport in ('flag_football', 'beach_volleyball'));
alter table games drop constraint if exists games_sport_check;
alter table games add constraint games_sport_check check (sport in ('flag_football', 'beach_volleyball'));
alter table leagues drop constraint if exists leagues_sport_check;
alter table leagues add constraint leagues_sport_check check (sport in ('flag_football', 'beach_volleyball'));

-- Make the new columns available to the app right away.
notify pgrst, 'reload schema';
