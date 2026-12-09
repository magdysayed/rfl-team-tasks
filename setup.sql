-- RFL Team Tasks: Supabase setup (safe to run again; it also upgrades older versions)
-- Every person has their own PIN and a role:
--   owner      : sees everything, manages everyone, can assign any task to anyone (including the lead)
--   lead       : sees everything, creates tasks, assigns instructors, manages instructors
--   admin      : (secretary) manages the timetable for all trainers; sees only tasks assigned to them
--   instructor : sees ONLY the tasks assigned to them and their own timetable
-- Before running: replace the PINs in the "starting people" section at the bottom.
-- Paste this whole file into Supabase > SQL Editor > New query, then press Run.

create extension if not exists pgcrypto;

-- ---------- tables ----------
create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table members add column if not exists role text not null default 'instructor';
alter table members add column if not exists pin_hash text;
alter table members drop column if exists is_lead;

create table if not exists tasks (
  id text primary key,
  title text not null,
  descr text not null default '',
  due date,
  items jsonb not null default '[]'::jsonb,
  assignees jsonb not null default '[]'::jsonb,
  status text not null default 'open',
  created_at timestamptz not null default now()
);
create table if not exists progress (
  task_id text not null references tasks(id) on delete cascade,
  member_id uuid not null references members(id) on delete cascade,
  done jsonb not null default '{}'::jsonb,
  state text not null default 'todo',
  updated_at timestamptz not null default now(),
  primary key (task_id, member_id)
);
create table if not exists updates (
  id uuid primary key default gen_random_uuid(),
  task_id text not null references tasks(id) on delete cascade,
  member_id uuid not null references members(id) on delete cascade,
  text text not null default '',
  state text,
  pct int,
  created_at timestamptz not null default now()
);
drop table if exists settings;

-- ---------- security: no direct table access at all; everything goes through PIN-checked functions ----------
alter table members  enable row level security;
alter table tasks    enable row level security;
alter table progress enable row level security;
alter table updates  enable row level security;
drop policy if exists r_members on members;
drop policy if exists r_tasks on tasks;
drop policy if exists r_progress on progress;
drop policy if exists r_updates on updates;
revoke all on members, tasks, progress, updates from anon, authenticated;

-- old function signatures (earlier version)
drop function if exists check_pin(text);
drop function if exists pin_role(text);
drop function if exists save_progress(text,text,uuid,jsonb,text);
drop function if exists add_update(text,text,uuid,text,text,int);
drop function if exists join_task(text,text,uuid);
drop function if exists admin_save_task(text,jsonb);
drop function if exists admin_delete_task(text,text);
drop function if exists admin_save_member(text,text,boolean);

-- who is calling? returns their role, or null when the name/PIN pair is wrong
create or replace function member_role(p_me uuid, p_pin text) returns text
language sql stable security definer set search_path = public, extensions as $$
  select role from members where id = p_me and active and pin_hash is not null and pin_hash = crypt(p_pin, pin_hash);
$$;

-- names for the sign-in list (no PINs, no roles)
create or replace function list_members() returns table(id uuid, name text)
language sql stable security definer set search_path = public as $$
  select id, name from members where active order by name;
$$;

create or replace function sign_in(p_me uuid, p_pin text) returns text
language sql stable security definer set search_path = public, extensions as $$ select member_role(p_me, p_pin); $$;

-- everything the caller is allowed to see, in one call
create or replace function get_data(p_me uuid, p_pin text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare r text; mgr boolean;
begin
  r := member_role(p_me, p_pin);
  if r is null then raise exception 'Wrong PIN'; end if;
  mgr := r in ('owner','lead');
  return jsonb_build_object(
    'role', r,
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'active',m.active,'role',case when mgr then m.role end) order by m.name),'[]')
                from members m where mgr or m.active),
    'tasks', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc),'[]') from tasks t
              where mgr or t.assignees ? p_me::text),
    'progress', (select coalesce(jsonb_agg(to_jsonb(p)),'[]') from progress p join tasks t on t.id = p.task_id
              where mgr or t.assignees ? p_me::text),
    'updates', (select coalesce(jsonb_agg(to_jsonb(u) order by u.created_at desc),'[]') from (
                 select u.* from updates u join tasks t on t.id = u.task_id
                 where mgr or t.assignees ? p_me::text order by u.created_at desc limit 300) u)
  );
end $$;

create or replace function save_progress(p_me uuid, p_pin text, p_task text, p_done jsonb, p_state text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if member_role(p_me, p_pin) is null then raise exception 'Wrong PIN'; end if;
  if not exists (select 1 from tasks where id = p_task and assignees ? p_me::text) then raise exception 'Not your task'; end if;
  insert into progress(task_id, member_id, done, state, updated_at)
  values (p_task, p_me, coalesce(p_done,'{}'::jsonb), coalesce(p_state,'todo'), now())
  on conflict (task_id, member_id) do update set done = excluded.done, state = excluded.state, updated_at = now();
end $$;

create or replace function add_update(p_me uuid, p_pin text, p_task text, p_text text, p_state text, p_pct int)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare r text;
begin
  r := member_role(p_me, p_pin);
  if r is null then raise exception 'Wrong PIN'; end if;
  if r = 'instructor' and not exists (select 1 from tasks where id = p_task and assignees ? p_me::text) then raise exception 'Not your task'; end if;
  insert into updates(task_id, member_id, text, state, pct) values (p_task, p_me, left(coalesce(p_text,''),1500), p_state, p_pct);
end $$;

create or replace function admin_save_task(p_me uuid, p_pin text, p_task jsonb)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare r text; a jsonb; owners jsonb;
begin
  r := member_role(p_me, p_pin);
  if r is null or r not in ('owner','lead') then raise exception 'Only the owner or lead can manage tasks'; end if;
  a := coalesce(p_task->'assignees','[]'::jsonb);
  if r = 'lead' then
    -- the lead cannot add or remove the owner; keep whatever the owner set for themselves
    select coalesce(jsonb_agg(x),'[]') into a from jsonb_array_elements(a) x
      where not exists (select 1 from members m where m.id::text = x #>> '{}' and m.role = 'owner');
    select coalesce(jsonb_agg(x),'[]') into owners from tasks t, jsonb_array_elements(t.assignees) x
      where t.id = p_task->>'id' and exists (select 1 from members m where m.id::text = x #>> '{}' and m.role = 'owner');
    a := a || coalesce(owners,'[]'::jsonb);
  end if;
  insert into tasks(id, title, descr, due, items, assignees, status)
  values (p_task->>'id', p_task->>'title', coalesce(p_task->>'descr',''), nullif(p_task->>'due','')::date,
          coalesce(p_task->'items','[]'::jsonb), a, coalesce(p_task->>'status','open'))
  on conflict (id) do update set title=excluded.title, descr=excluded.descr, due=excluded.due,
     items=excluded.items, assignees=excluded.assignees, status=excluded.status;
end $$;

create or replace function admin_delete_task(p_me uuid, p_pin text, p_id text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if coalesce(member_role(p_me, p_pin),'') not in ('owner','lead') then raise exception 'Only the owner or lead can delete tasks'; end if;
  delete from tasks where id = p_id;
end $$;

-- add or edit a person. p_new_pin: leave empty to keep the current PIN.
-- owner: can change anyone. lead: can add and edit instructors only.
create or replace function admin_save_member(p_me uuid, p_pin text, p_name text, p_active boolean, p_role text, p_new_pin text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare r text; cur text; nr text := coalesce(nullif(p_role,''),'instructor');
begin
  r := member_role(p_me, p_pin);
  if r is null or r not in ('owner','lead') then raise exception 'Only the owner or lead can manage people'; end if;
  if nr not in ('owner','lead','admin','instructor') then raise exception 'Unknown role'; end if;
  select role into cur from members where name = trim(p_name);
  if r = 'lead' and (nr <> 'instructor' or coalesce(cur,'instructor') <> 'instructor') then raise exception 'The lead can only manage instructors'; end if;
  if cur is null and coalesce(p_new_pin,'') = '' then raise exception 'A new person needs a PIN'; end if;
  if cur = 'owner' and (nr <> 'owner' or not coalesce(p_active,true))
     and (select count(*) from members where role = 'owner' and active) <= 1 then raise exception 'The platform needs at least one owner'; end if;
  if coalesce(p_new_pin,'') <> '' and length(p_new_pin) < 4 then raise exception 'PIN must be at least 4 digits'; end if;
  insert into members(name, active, role, pin_hash)
  values (trim(p_name), coalesce(p_active,true), nr, crypt(p_new_pin, gen_salt('bf')))
  on conflict (name) do update set active = excluded.active, role = excluded.role,
     pin_hash = case when coalesce(p_new_pin,'') <> '' then excluded.pin_hash else members.pin_hash end;
end $$;


-- anyone can change their own PIN (they must know the current one)
create or replace function change_my_pin(p_me uuid, p_pin text, p_new_pin text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if member_role(p_me, p_pin) is null then raise exception 'Your current PIN is wrong'; end if;
  if length(coalesce(p_new_pin,'')) < 4 then raise exception 'PIN must be at least 4 digits'; end if;
  update members set pin_hash = crypt(p_new_pin, gen_salt('bf')) where id = p_me;
end $$;

-- ---------- owner-only controls ----------
create or replace function owner_check(p_me uuid, p_pin text) returns void
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if coalesce(member_role(p_me, p_pin),'') <> 'owner' then raise exception 'Only the owner can do this'; end if;
end $$;

create or replace function owner_update_member(p_me uuid, p_pin text, p_id uuid, p_name text, p_role text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare cur text;
begin
  perform owner_check(p_me, p_pin);
  if p_role not in ('owner','lead','admin','instructor') then raise exception 'Unknown role'; end if;
  if coalesce(trim(p_name),'') = '' then raise exception 'Name is required'; end if;
  select role into cur from members where id = p_id;
  if cur = 'owner' and p_role <> 'owner' and (select count(*) from members where role = 'owner' and active) <= 1 then
    raise exception 'The platform needs at least one owner'; end if;
  update members set name = trim(p_name), role = p_role where id = p_id;
end $$;

create or replace function owner_delete_member(p_me uuid, p_pin text, p_id uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform owner_check(p_me, p_pin);
  if p_id = p_me then raise exception 'You cannot delete yourself'; end if;
  update tasks set assignees = assignees - p_id::text where assignees ? p_id::text;
  delete from members where id = p_id;   -- their progress and updates are deleted with them
end $$;

create or replace function owner_delete_update(p_me uuid, p_pin text, p_id uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform owner_check(p_me, p_pin);
  delete from updates where id = p_id;
end $$;

create or replace function owner_reset_progress(p_me uuid, p_pin text, p_task text, p_member uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform owner_check(p_me, p_pin);
  delete from progress where task_id = p_task and member_id = p_member;
end $$;

revoke execute on function member_role(uuid,text) from public, anon, authenticated;
revoke execute on function owner_check(uuid,text) from public, anon, authenticated;
grant execute on function list_members(), sign_in(uuid,text), get_data(uuid,text),
  save_progress(uuid,text,text,jsonb,text), add_update(uuid,text,text,text,text,int),
  admin_save_task(uuid,text,jsonb), admin_delete_task(uuid,text,text),
  admin_save_member(uuid,text,text,boolean,text,text),
  owner_update_member(uuid,text,uuid,text,text), owner_delete_member(uuid,text,uuid),
  owner_delete_update(uuid,text,uuid), owner_reset_progress(uuid,text,text,uuid), change_my_pin(uuid,text,text) to anon, authenticated;


-- ---------- timetable (schedule of sessions for every trainer) ----------
create table if not exists schools (
  name text primary key,
  created_at timestamptz not null default now()
);
create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references members(id) on delete cascade,
  day date not null,
  start_time time not null,
  end_time time not null,
  place text not null default 'academy',     -- 'academy' or 'school'
  school text,                               -- school name when place = 'school'
  kind text not null default '',             -- BricQ Motion, Quarky, SPIKE Prime, Competition ... or free text
  competition text,                          -- VEX, FLL, Codeavour, WRO or free text when kind = 'Competition'
  notes text not null default '',
  status text not null default 'scheduled',  -- scheduled, done, cancelled
  series uuid,                               -- same value for sessions created together as a weekly repeat
  created_by uuid references members(id) on delete set null,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);
create index if not exists sessions_day on sessions(day);
alter table sessions add column if not exists series_no int;      -- 3 in "session 3 of 6"
alter table sessions add column if not exists series_total int;   -- 6 in "session 3 of 6"
alter table schools  enable row level security;
alter table sessions enable row level security;
revoke all on schools, sessions from anon, authenticated;

-- only the admin (secretary) edits the timetable; owner and lead see all of it read-only
create or replace function sched_editor(p_me uuid, p_pin text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(member_role(p_me, p_pin) = 'admin', false);
$$;

-- timetable between two dates. Admin, owner and lead see everyone (only admin edits); trainers see only their own.
create or replace function get_schedule(p_me uuid, p_pin text, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare r text; ed boolean;
begin
  r := member_role(p_me, p_pin);
  if r is null then raise exception 'Wrong PIN'; end if;
  ed := r in ('owner','lead','admin');   -- ed = can see everyone
  return jsonb_build_object(
    'editor', r = 'admin', 'all', ed,
    'trainers', (select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'name',m.name) order by m.name),'[]') from members m
                 where m.active and m.role in ('lead','instructor') and (ed or m.id = p_me)),
    'schools', (select coalesce(jsonb_agg(name order by name),'[]') from schools),
    'sessions', (select coalesce(jsonb_agg(to_jsonb(x) order by x.day, x.start_time),'[]') from sessions x
                 where x.day between p_from and p_to and (ed or x.trainer_id = p_me))
  );
end $$;

-- add or edit one session. p_repeat_weeks > 1 adds the same session every week (only when adding).
create or replace function save_session(p_me uuid, p_pin text, p_s jsonb, p_repeat_weeks int)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare sid uuid := nullif(p_s->>'id','')::uuid; ser uuid; n int := greatest(1, least(coalesce(p_repeat_weeks,1), 52)); i int;
begin
  if not sched_editor(p_me, p_pin) then raise exception 'Only the timetable admin can edit the schedule'; end if;
  if not exists (select 1 from members where id = (p_s->>'trainer_id')::uuid and active) then raise exception 'Choose a trainer'; end if;
  if (p_s->>'end_time')::time <= (p_s->>'start_time')::time then raise exception 'End time must be after start time'; end if;
  if p_s->>'place' = 'school' and coalesce(trim(p_s->>'school'),'') <> '' then
    insert into schools(name) values (trim(p_s->>'school')) on conflict do nothing;
  end if;
  if sid is not null and exists (select 1 from sessions where id = sid) then
    update sessions set trainer_id = (p_s->>'trainer_id')::uuid, day = (p_s->>'day')::date,
      start_time = (p_s->>'start_time')::time, end_time = (p_s->>'end_time')::time,
      place = coalesce(p_s->>'place','academy'), school = nullif(trim(coalesce(p_s->>'school','')),''),
      kind = left(coalesce(p_s->>'kind',''),80), competition = nullif(left(trim(coalesce(p_s->>'competition','')),80),''),
      notes = left(coalesce(p_s->>'notes',''),500), status = coalesce(p_s->>'status','scheduled')
    where id = sid;
    return;
  end if;
  ser := case when n > 1 then gen_random_uuid() end;
  for i in 0 .. n-1 loop
    insert into sessions(trainer_id, day, start_time, end_time, place, school, kind, competition, notes, series, created_by)
    values ((p_s->>'trainer_id')::uuid, (p_s->>'day')::date + i*7, (p_s->>'start_time')::time, (p_s->>'end_time')::time,
            coalesce(p_s->>'place','academy'), nullif(trim(coalesce(p_s->>'school','')),''), left(coalesce(p_s->>'kind',''),80),
            nullif(left(trim(coalesce(p_s->>'competition','')),80),''), left(coalesce(p_s->>'notes',''),500), ser, p_me);
  end loop;
end $$;

-- add a course: the same session on a list of dates (e.g. 6 sessions, twice a week). Numbered 1..n.
create or replace function save_sessions(p_me uuid, p_pin text, p_s jsonb, p_days jsonb)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare ser uuid := gen_random_uuid(); n int; i int := 0; d text;
begin
  if not sched_editor(p_me, p_pin) then raise exception 'Only the timetable admin can edit the schedule'; end if;
  if not exists (select 1 from members where id = (p_s->>'trainer_id')::uuid and active) then raise exception 'Choose a trainer'; end if;
  if (p_s->>'end_time')::time <= (p_s->>'start_time')::time then raise exception 'End time must be after start time'; end if;
  n := jsonb_array_length(coalesce(p_days,'[]'::jsonb));
  if n < 1 or n > 80 then raise exception 'Choose between 1 and 80 sessions'; end if;
  if p_s->>'place' = 'school' and coalesce(trim(p_s->>'school'),'') <> '' then
    insert into schools(name) values (trim(p_s->>'school')) on conflict do nothing;
  end if;
  for d in select value from jsonb_array_elements_text(p_days) order by value loop
    i := i + 1;
    insert into sessions(trainer_id, day, start_time, end_time, place, school, kind, competition, notes, series, series_no, series_total, created_by)
    values ((p_s->>'trainer_id')::uuid, d::date, (p_s->>'start_time')::time, (p_s->>'end_time')::time,
            coalesce(p_s->>'place','academy'), nullif(trim(coalesce(p_s->>'school','')),''), left(coalesce(p_s->>'kind',''),80),
            nullif(left(trim(coalesce(p_s->>'competition','')),80),''), left(coalesce(p_s->>'notes',''),500),
            case when n > 1 then ser end, case when n > 1 then i end, case when n > 1 then n end, p_me);
  end loop;
end $$;

-- delete one session, or (p_following = true) this one and the later weeks of the same repeat
create or replace function delete_session(p_me uuid, p_pin text, p_id uuid, p_following boolean)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare s sessions;
begin
  if not sched_editor(p_me, p_pin) then raise exception 'Only the timetable admin can edit the schedule'; end if;
  select * into s from sessions where id = p_id;
  if s.id is null then return; end if;
  if coalesce(p_following,false) and s.series is not null then
    delete from sessions where series = s.series and day >= s.day;
  else
    delete from sessions where id = p_id;
  end if;
end $$;

-- a trainer marks their own session done (or back to scheduled); the admin can set any status
create or replace function set_session_status(p_me uuid, p_pin text, p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare r text;
begin
  r := member_role(p_me, p_pin);
  if r is null then raise exception 'Wrong PIN'; end if;
  if p_status not in ('scheduled','done','cancelled') then raise exception 'Unknown status'; end if;
  if r = 'admin' then
    update sessions set status = p_status where id = p_id;
  else
    if p_status = 'cancelled' then raise exception 'Ask the admin to cancel a session'; end if;
    update sessions set status = p_status where id = p_id and trainer_id = p_me;
  end if;
end $$;

create or replace function save_school(p_me uuid, p_pin text, p_name text, p_remove boolean)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not sched_editor(p_me, p_pin) then raise exception 'Only the timetable admin can edit the schedule'; end if;
  if coalesce(p_remove,false) then delete from schools where name = p_name;
  elsif coalesce(trim(p_name),'') <> '' then insert into schools(name) values (left(trim(p_name),80)) on conflict do nothing; end if;
end $$;

revoke execute on function sched_editor(uuid,text) from public, anon, authenticated;
grant execute on function get_schedule(uuid,text,date,date), save_session(uuid,text,jsonb,int),
  delete_session(uuid,text,uuid,boolean), save_sessions(uuid,text,jsonb,jsonb), set_session_status(uuid,text,uuid,text), save_school(uuid,text,text,boolean) to anon, authenticated;

insert into schools(name) values ('مدارس ميادين المعرفة'), ('مدارس جدارة') on conflict do nothing;

-- ---------- starting people (CHANGE THE PINs before running; only added if missing) ----------
create or replace function pg_temp.seed(n text, r text, p text, a boolean) returns void language sql as $$
  insert into members(name, role, pin_hash, active) values (n, r, extensions.crypt(p, extensions.gen_salt('bf')), a)
  on conflict (name) do nothing;   -- existing people keep their current PIN and role
$$;
select pg_temp.seed('Majed', 'owner',      'OWNER_PIN',      true);
select pg_temp.seed('Magdy', 'lead',       'LEAD_PIN',       true);
select pg_temp.seed('Milaf', 'instructor', 'INSTRUCTOR_PIN', true);
select pg_temp.seed('Hamza', 'instructor', 'INSTRUCTOR_PIN', true);
select pg_temp.seed('Rahaf', 'instructor', 'INSTRUCTOR_PIN', true);
select pg_temp.seed('Hanan', 'admin',      'INSTRUCTOR_PIN', true);

-- ---------- starting tasks (only added if missing) ----------
insert into tasks(id, title, descr, items) values
('quarky-explorer-practice', 'Practise the Quarky Explorer Path (ages 9-12)',
 'Open each session deck, read the speaker notes and practise the full session yourself: build the robot, run every code example and try all three tasks. Tick each session when done. Send an update after each practice day: what worked, any problem with code, parts or timing, and questions for the team.',
 (select jsonb_agg(jsonb_build_object('id', 'l'||l||'s'||s, 'label', 'L'||l||' S'||s||': build the robot, run every code example and all 3 tasks'))
  from generate_series(1,3) l, generate_series(1,6) s)),
('quarky-pro-practice', 'Practise the Quarky PRO Path (ages 11-13)',
 'Open each session deck, read the speaker notes and practise the full session yourself: build the robot, run every code example and try all three tasks. Tick each session when done. Send an update after each practice day: what worked, any problem with code, parts or timing, and questions for the team.',
 (select jsonb_agg(jsonb_build_object('id', 'p'||l||'s'||s, 'label', 'P'||l||' S'||s||': build the robot, run every code example and all 3 tasks'))
  from generate_series(1,3) l, generate_series(1,6) s))
on conflict (id) do nothing;
