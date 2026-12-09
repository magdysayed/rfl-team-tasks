# RFL Team Tasks

A simple task tracker for RFL Academy instructors. The lead creates tasks with checklists; instructors tick items, set a status and send progress updates. The dashboard shows each instructor's progress, blocked items, overdue tasks and a live feed of updates.

Live site: https://magdysayed.github.io/rfl-team-tasks/

## How it works
- Static website (HTML, CSS, JavaScript) hosted on GitHub Pages
- Data stored in Supabase (Postgres)
- Sign-in: choose your name + your own PIN.
- Roles: **owner** (sees everything, can assign any task to anyone, manages everyone), **lead** (sees everything, creates tasks, manages instructors), **instructor** (sees only tasks assigned to them).
- The tables are closed to the public; all reads and writes go through PIN-checked database functions (`setup.sql`), so instructors cannot see tasks that aren't theirs.

## Setup (one time)
1. Create a free Supabase project.
2. Open `setup.sql`, replace the PIN placeholders (OWNER_PIN, LEAD_PIN, INSTRUCTOR_PIN) at the bottom, then paste it into Supabase > SQL Editor and run it.
3. Put the Project URL and anon key into `config.js`.
4. GitHub > Settings > Pages: deploy from the `main` branch, root folder.

## Using it
- **Owner (Majed):** everything the lead can do, plus on the *Team* page: change anyone's role, rename, set a new PIN, remove or permanently delete people. On a task page he can delete any update and reset anyone's progress.
- **Owner / lead:** use *Dashboard* to follow everyone, *New task* to create a task and tick who should do it, *Team* to add people, remove them from the sign-in list or set a new PIN, and the task page to edit, close or delete.
- **Schedule:** Hanan (admin) adds, edits and deletes sessions for every trainer (academy or school, session type, competition, weekly repeat). Majed and Magdy see the full timetable read-only. Each trainer sees only their own sessions and ticks them when done.
- **Language:** the العربية / English button at the top switches the whole site (Arabic is right-to-left).
- **Everyone:** *Change my PIN* at the top of the page.
- **Instructors:** open *My tasks*, tick checklist items, set a status and send an update.
