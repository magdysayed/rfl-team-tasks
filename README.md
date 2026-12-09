# RFL Team Tasks

A simple task tracker for RFL Academy instructors. The lead creates tasks with checklists; instructors tick items, set a status and send progress updates. The dashboard shows each instructor's progress, blocked items, overdue tasks and a live feed of updates.

Live site: https://magdysayed.github.io/rfl-team-tasks/

## How it works
- Static website (HTML, CSS, JavaScript) hosted on GitHub Pages
- Data stored in Supabase (Postgres)
- Sign-in: choose your name + team PIN. The lead uses the admin PIN.
- Everyone can read the data; all changes go through PIN-checked database functions (`setup.sql`)

## Setup (one time)
1. Create a free Supabase project.
2. Open `setup.sql`, change the two PINs (`1234` team, `9999` admin), then paste it into Supabase > SQL Editor and run it.
3. Put the Project URL and anon key into `config.js`.
4. GitHub > Settings > Pages: deploy from the `main` branch, root folder.

## Using it
- **Lead:** sign in with the admin PIN. Use *New task* to create tasks, *Team* to add or hide people, and the task page to edit, close or delete.
- **Instructors:** sign in with the team PIN, open *My tasks*, tick checklist items, set a status and send an update.

To change a PIN later, run in the SQL Editor:
```sql
update settings set value = crypt('NEW_PIN', gen_salt('bf')) where key = 'team_pin';
```
