-- RFL Team Tasks: one-time Supabase setup
-- 1) Change the two PINs below (team PIN for instructors, admin PIN for the lead)
-- 2) Paste this whole file into Supabase > SQL Editor > New query, then press Run

create extension if not exists pgcrypto;

-- ---------- tables ----------
create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  is_lead boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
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
create table if not exists settings (key text primary key, value text not null);

-- ---------- PINs (CHANGE THESE before running) ----------
insert into settings(key, value) values
  ('team_pin',  crypt('1234', gen_salt('bf'))),
  ('admin_pin', crypt('9999', gen_salt('bf')))
on conflict (key) do update set value = excluded.value;

-- ---------- security: everyone can read, writes only through PIN-checked functions ----------
alter table members  enable row level security;
alter table tasks    enable row level security;
alter table progress enable row level security;
alter table updates  enable row level security;
alter table settings enable row level security;   -- no policy: nobody can read PIN hashes
drop policy if exists r_members on members;   create policy r_members  on members  for select using (true);
drop policy if exists r_tasks on tasks;       create policy r_tasks    on tasks    for select using (true);
drop policy if exists r_progress on progress; create policy r_progress on progress for select using (true);
drop policy if exists r_updates on updates;   create policy r_updates  on updates  for select using (true);

grant usage on schema public to anon, authenticated;
grant select on members, tasks, progress, updates to anon, authenticated;
revoke insert, update, delete on members, tasks, progress, updates from anon, authenticated;
revoke all on settings from anon, authenticated;

create or replace function pin_role(p_pin text) returns text
language sql security definer set search_path = public, extensions as $$
  select case
    when exists (select 1 from settings where key='admin_pin' and value = crypt(p_pin, value)) then 'admin'
    when exists (select 1 from settings where key='team_pin'  and value = crypt(p_pin, value)) then 'team'
    else null end;
$$;

create or replace function check_pin(p_pin text) returns text
language sql security definer set search_path = public, extensions as $$ select pin_role(p_pin); $$;

create or replace function save_progress(p_pin text, p_task text, p_member uuid, p_done jsonb, p_state text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if pin_role(p_pin) is null then raise exception 'Wrong PIN'; end if;
  insert into progress(task_id, member_id, done, state, updated_at)
  values (p_task, p_member, coalesce(p_done,'{}'::jsonb), coalesce(p_state,'todo'), now())
  on conflict (task_id, member_id) do update set done = excluded.done, state = excluded.state, updated_at = now();
end $$;

create or replace function add_update(p_pin text, p_task text, p_member uuid, p_text text, p_state text, p_pct int)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if pin_role(p_pin) is null then raise exception 'Wrong PIN'; end if;
  insert into updates(task_id, member_id, text, state, pct) values (p_task, p_member, left(coalesce(p_text,''),1500), p_state, p_pct);
end $$;

create or replace function join_task(p_pin text, p_task text, p_member uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if pin_role(p_pin) is null then raise exception 'Wrong PIN'; end if;
  update tasks set assignees = assignees || to_jsonb(p_member::text)
  where id = p_task and not (assignees ? p_member::text);
end $$;

create or replace function admin_save_task(p_pin text, p_task jsonb)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if pin_role(p_pin) is distinct from 'admin' then raise exception 'Admin PIN required'; end if;
  insert into tasks(id, title, descr, due, items, assignees, status)
  values (p_task->>'id', p_task->>'title', coalesce(p_task->>'descr',''), nullif(p_task->>'due','')::date,
          coalesce(p_task->'items','[]'::jsonb), coalesce(p_task->'assignees','[]'::jsonb), coalesce(p_task->>'status','open'))
  on conflict (id) do update set title=excluded.title, descr=excluded.descr, due=excluded.due,
     items=excluded.items, assignees=excluded.assignees, status=excluded.status;
end $$;

create or replace function admin_delete_task(p_pin text, p_id text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if pin_role(p_pin) is distinct from 'admin' then raise exception 'Admin PIN required'; end if;
  delete from tasks where id = p_id;
end $$;

create or replace function admin_save_member(p_pin text, p_name text, p_active boolean)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if pin_role(p_pin) is distinct from 'admin' then raise exception 'Admin PIN required'; end if;
  insert into members(name, active) values (trim(p_name), coalesce(p_active,true))
  on conflict (name) do update set active = excluded.active;
end $$;

grant execute on function check_pin(text), save_progress(text,text,uuid,jsonb,text), add_update(text,text,uuid,text,text,int),
  join_task(text,text,uuid), admin_save_task(text,jsonb), admin_delete_task(text,text), admin_save_member(text,text,boolean) to anon, authenticated;
revoke execute on function pin_role(text) from anon, authenticated, public;

-- ---------- starting data ----------
insert into members(name, is_lead) values ('Magdy', true), ('Milaf', false), ('Hamza', false), ('Lama', false)
on conflict (name) do nothing;

insert into tasks(id, title, descr, items) values
('quarky-explorer-practice', 'Practise the Quarky Explorer Path (ages 9-12)',
 'Open each session deck, read the speaker notes and practise the full session yourself: build the robot, run every code example and try all three tasks. Tick each session when done. Send an update after each practice day: what worked, any problem with code, parts or timing, and questions for the team.',
 '[{"id": "l1s1", "label": "L1 S1: Meet Quarky. Build the robot, run every code example and all 3 tasks"}, {"id": "l1s2", "label": "L1 S2: Pixel Artist. Build the robot, run every code example and all 3 tasks"}, {"id": "l1s3", "label": "L1 S3: Buttons, Touch & Upload Mode. Build the robot, run every code example and all 3 tasks"}, {"id": "l1s4", "label": "L1 S4: Let''s Move!. Build the robot, run every code example and all 3 tasks"}, {"id": "l1s5", "label": "L1 S5: Wireless Driver. Build the robot, run every code example and all 3 tasks"}, {"id": "l1s6", "label": "L1 S6: Final: Quarky Delivery Rover. Build the robot, run every code example and all 3 tasks"}, {"id": "l2s1", "label": "L2 S1: Infrared Eyes. Build the robot, run every code example and all 3 tasks"}, {"id": "l2s2", "label": "L2 S2: Line Follower Robot. Build the robot, run every code example and all 3 tasks"}, {"id": "l2s3", "label": "L2 S3: Robot Pet. Build the robot, run every code example and all 3 tasks"}, {"id": "l2s4", "label": "L2 S4: Ultrasonic Echoes. Build the robot, run every code example and all 3 tasks"}, {"id": "l2s5", "label": "L2 S5: Servo Motors & Radar. Build the robot, run every code example and all 3 tasks"}, {"id": "l2s6", "label": "L2 S6: Final: Autonomous Rescue Explorer. Build the robot, run every code example and all 3 tasks"}, {"id": "l3s1", "label": "L3 S1: Edge Detector Robot. Build the robot, run every code example and all 3 tasks"}, {"id": "l3s2", "label": "L3 S2: Gripper Robot. Build the robot, run every code example and all 3 tasks"}, {"id": "l3s3", "label": "L3 S3: Four-Wheel-Drive Robot. Build the robot, run every code example and all 3 tasks"}, {"id": "l3s4", "label": "L3 S4: Pick & Place Robot. Build the robot, run every code example and all 3 tasks"}, {"id": "l3s5", "label": "L3 S5: Robotic Arms & Coordinates. Build the robot, run every code example and all 3 tasks"}, {"id": "l3s6", "label": "L3 S6: Final: RFL Smart Warehouse. Build the robot, run every code example and all 3 tasks"}]'::jsonb),
('quarky-pro-practice', 'Practise the Quarky PRO Path (ages 11-13)',
 'Open each session deck, read the speaker notes and practise the full session yourself: build the robot, run every code example and try all three tasks. Tick each session when done. Send an update after each practice day: what worked, any problem with code, parts or timing, and questions for the team.',
 '[{"id": "p1s1", "label": "P1 S1: Precise Moves. Build the robot, run every code example and all 3 tasks"}, {"id": "p1s2", "label": "P1 S2: Data Detective. Build the robot, run every code example and all 3 tasks"}, {"id": "p1s3", "label": "P1 S3: Smooth Operator. Build the robot, run every code example and all 3 tasks"}, {"id": "p1s4", "label": "P1 S4: Junction Master. Build the robot, run every code example and all 3 tasks"}, {"id": "p1s5", "label": "P1 S5: Maze Runner. Build the robot, run every code example and all 3 tasks"}, {"id": "p1s6", "label": "P1 S6: Final: RFL Robo Mission. Build the robot, run every code example and all 3 tasks"}, {"id": "p2s1", "label": "P2 S1: Robot Eyes. Build the robot, run every code example and all 3 tasks"}, {"id": "p2s2", "label": "P2 S2: Teach the Machine. Build the robot, run every code example and all 3 tasks"}, {"id": "p2s3", "label": "P2 S3: Gesture Pilot. Build the robot, run every code example and all 3 tasks"}, {"id": "p2s4", "label": "P2 S4: Talk to Your Robot. Build the robot, run every code example and all 3 tasks"}, {"id": "p2s5", "label": "P2 S5: AI Sorting Station. Build the robot, run every code example and all 3 tasks"}, {"id": "p2s6", "label": "P2 S6: Final: AI Smart City Car. Build the robot, run every code example and all 3 tasks"}, {"id": "p3s1", "label": "P3 S1: Hello, Python. Build the robot, run every code example and all 3 tasks"}, {"id": "p3s2", "label": "P3 S2: Python Robot Control. Build the robot, run every code example and all 3 tasks"}, {"id": "p3s3", "label": "P3 S3: Python Line Follower PRO. Build the robot, run every code example and all 3 tasks"}, {"id": "p3s4", "label": "P3 S4: Quarky in the Cloud. Build the robot, run every code example and all 3 tasks"}, {"id": "p3s5", "label": "P3 S5: Smart Parking System. Build the robot, run every code example and all 3 tasks"}, {"id": "p3s6", "label": "P3 S6: Final: Smart City Innovation Challenge. Build the robot, run every code example and all 3 tasks"}]'::jsonb)
on conflict (id) do nothing;
