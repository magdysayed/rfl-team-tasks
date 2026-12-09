// RFL Team Tasks - Supabase version
(() => {
const CFG = window.RFL_CONFIG || {};
const $ = s => document.querySelector(s), app = $('#app');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STATES = {todo:'Not started', doing:'In progress', blocked:'Blocked', done:'Done'};
const MASCOT = 'assets/mascot.png';
let sb = null, me = null, pin = null, role = null, admin = false;
const ROLE = {owner:'owner', lead:'lead', instructor:'instructor'};
let members = [], tasks = [], progress = {}, updates = [], loaded = false;

const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2400); };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const ms = t => t ? new Date(t).getTime() : 0;
const ago = t => { const x = ms(t); if (!x) return 'no updates yet'; const m = Math.round((Date.now()-x)/60000); if (m < 1) return 'just now'; if (m < 60) return m+' min ago'; const h = Math.round(m/60); if (h < 24) return h+' h ago'; const d = Math.round(h/24); return d+' day'+(d>1?'s':'')+' ago'; };
const nm = id => (members.find(m => m.id === id) || {}).name || 'Someone';
const key = (t, u) => t + '__' + u;
const asg = t => (t.assignees || []).map(String);
const pct = (t, u) => { const p = progress[key(t.id,u)], n = (t.items||[]).length; if (!n) return p && p.state === 'done' ? 100 : 0; const d = (t.items||[]).filter(i => p && p.done && p.done[i.id]).length; return Math.round(d*100/n); };
const stateOf = (t, u) => { const p = progress[key(t.id,u)]; if (p && p.state) return p.state; return pct(t,u) > 0 ? 'doing' : 'todo'; };
const late = t => t.due && t.status !== 'closed' && t.due < today();
const lastUp = (tid, uid) => { const u = updates.find(x => x.task_id === tid && (!uid || x.member_id === uid)); return u ? u.created_at : 0; };

// ---------- session ----------
let owner = false;
const setRole = r => { role = r; admin = r === 'owner' || r === 'lead'; owner = r === 'owner'; };
function loadSession(){ try { const s = JSON.parse(localStorage.getItem('rfl_tasks_session2') || 'null'); if (s) { me = s.me; pin = s.pin; setRole(s.role); } } catch(e){} }
function saveSession(){ try { localStorage.setItem('rfl_tasks_session2', JSON.stringify({me, pin, role})); } catch(e){} }
function logout(){ SC.data = null; SC.key = ''; SC.mode = null; SC.filter = ''; try { localStorage.removeItem('rfl_tasks_session2'); localStorage.removeItem('rfl_tasks_session'); } catch(e){} me = pin = null; setRole(null); tasks = []; progress = {}; updates = []; loadAll().catch(() => render()); }

async function rpc(fn, args){ const { error } = await sb.rpc(fn, {p_me: me, p_pin: pin, ...args}); if (error) throw error; await loadAll(); }

async function loadAll(){
  if (!me){
    const { data, error } = await sb.rpc('list_members'); if (error) throw error;
    members = data.map(m => ({...m, active:true})); tasks = []; progress = {}; updates = []; loaded = true; render(); return;
  }
  const { data, error } = await sb.rpc('get_data', {p_me: me, p_pin: pin});
  if (error){ if (/PIN/i.test(error.message || '')) { toast('Please sign in again'); return logout(); } throw error; }
  if (data.role !== role){ setRole(data.role); saveSession(); }
  members = data.members; tasks = data.tasks.sort((a,b) => (a.due||'9999').localeCompare(b.due||'9999'));
  progress = {}; data.progress.forEach(x => progress[key(x.task_id, x.member_id)] = x);
  updates = data.updates; loaded = true; render();
}

// ---------- views ----------
const view = () => (location.hash || '#dashboard').slice(1) || 'dashboard';
function setNav(v){ if (v.startsWith('schedule')) v = 'schedule'; $('#nav').hidden = !me; document.querySelectorAll('#nav .lead').forEach(a => a.hidden = !admin);
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === v || (v.startsWith('task-') && a.dataset.v === 'dashboard')));
  $('#who').innerHTML = me ? `Signed in as ${esc(nm(me))}${role ? ' ('+esc(ROLE[role]||role)+')' : ''} · <button class="out" id="mypin">Change my PIN</button> · <button class="out" id="out">Sign out</button>` : 'Assign. Practise. Report progress.';
  const o = $('#out'); if (o) o.onclick = logout; const mp = $('#mypin'); if (mp) mp.onclick = () => { location.hash = '#pin'; }; }

function render(){ renderView(); if (owner) wireOwner(); }
function wireOwner(){
  app.querySelectorAll('.del-up').forEach(b => b.onclick = () => { if (b.dataset.sure){ rpc('owner_delete_update', {p_id:b.dataset.up}).then(() => toast('Update deleted')).catch(e => toast(e.message || 'Could not delete')); } else { b.dataset.sure = 1; b.textContent = 'Click again to delete'; } });
  app.querySelectorAll('.reset-pr').forEach(b => b.onclick = () => { if (b.dataset.sure){ rpc('owner_reset_progress', {p_task:b.dataset.t, p_member:b.dataset.u}).then(() => toast('Progress reset')).catch(e => toast(e.message || 'Could not reset')); } else { b.dataset.sure = 1; b.textContent = 'Click again to reset'; } });
}
function renderView(){
  if (!sb) return;
  if (view() === 'schedule' && SC.formOpen) return;
  if (!loaded){ app.innerHTML = '<div class="empty"><p>Loading the team tracker…</p></div>'; return; }
  const v = view(); setNav(v);
  if (!me) return renderLogin();
  if (v === 'new' && admin) return renderForm();
  if (v.startsWith('edit-') && admin) return renderForm(tasks.find(t => t.id === v.slice(5)));
  if (v === 'team' && admin) return renderTeam();
  if (v === 'pin') return renderPin();
  if (v === 'schedule') return renderSchedule();
  if (v.startsWith('task-')) return renderTask(tasks.find(t => t.id === v.slice(5)));
  if (v === 'mine' || !admin) return renderMine();
  renderDash();
}

function renderLogin(){
  const act = members.filter(m => m.active);
  app.innerHTML = `<form class="login" id="lf"><img src="${MASCOT}" alt=""><h2>Welcome to Team Tasks</h2><p class="muted">Choose your name and enter your PIN.</p>
    <select id="lm" required><option value="">Your name…</option>${act.map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}</select>
    <input id="lp" type="password" inputmode="numeric" placeholder="PIN" required autocomplete="current-password">
    <button class="btn" type="submit">Sign in</button><div class="err" id="le"></div></form>`;
  $('#lf').addEventListener('submit', async e => { e.preventDefault(); const id = $('#lm').value, p = $('#lp').value.trim(); if (!id || !p) return;
    const { data, error } = await sb.rpc('sign_in', {p_me: id, p_pin: p});
    if (error || !data){ $('#le').textContent = 'Wrong PIN. Ask your lead for your PIN.'; return; }
    me = id; pin = p; setRole(data); saveSession(); location.hash = admin ? '#dashboard' : (data === 'admin' ? '#schedule' : '#mine'); loaded = false; render(); loadAll().catch(() => toast('Could not load tasks')); });
}

function personRows(t){ const a = asg(t); if (!a.length) return '<p class="muted">No one assigned yet. Edit the task to assign people.</p>';
  return a.map(u => { const p = pct(t,u), s = stateOf(t,u); return `<div class="row"><span>${esc(nm(u))}</span><div class="bar" title="${p}%"><i style="width:${p}%"></i></div><span><span class="chip ${s}">${p}% · ${esc(STATES[s])}</span>${owner && progress[key(t.id,u)] ? ` <button class="out reset-pr" data-t="${esc(t.id)}" data-u="${esc(u)}">Reset</button>` : ''}</span></div>`; }).join(''); }

function taskCard(t){ const n = (t.items||[]).length; return `<div class="card"><a class="title" href="#task-${esc(t.id)}"><h2>${esc(t.title)}</h2></a>
  <div class="meta">${n} checklist item${n===1?'':'s'} · ${t.due ? 'due '+esc(t.due) : 'no due date'} ${late(t) ? '<span class="chip late">Overdue</span>' : ''} ${t.status==='closed' ? '<span class="chip done">Closed</span>' : ''} · last update ${esc(ago(lastUp(t.id)))}</div>${personRows(t)}</div>`; }

function feedHtml(list, title){ return `<div class="feed"><h2>${esc(title)}</h2>${list.length ? list.slice(0,25).map(u => { const t = tasks.find(x => x.id === u.task_id);
  return `<div class="up"><div class="h"><span>${esc(nm(u.member_id))} · ${esc(t ? t.title : 'Task')}</span><span>${u.state ? `<span class="chip ${esc(u.state)}">${esc(STATES[u.state]||u.state)}</span> ` : ''}${esc(ago(u.created_at))}</span></div>${u.text ? `<p>${esc(u.text)}</p>` : ''}${owner ? `<button class="out del-up" data-up="${esc(u.id)}">Delete</button>` : ''}</div>`; }).join('') : '<p class="muted">No updates yet. Updates from instructors appear here.</p>'}</div>`; }

function renderDash(){
  const open = tasks.filter(t => t.status !== 'closed'), people = new Set(); open.forEach(t => asg(t).forEach(u => people.add(u)));
  const blocked = open.reduce((n,t) => n + asg(t).filter(u => stateOf(t,u) === 'blocked').length, 0);
  const week = updates.filter(u => ms(u.created_at) > Date.now()-7*864e5).length, overdue = open.filter(late).length;
  const closed = tasks.filter(t => t.status === 'closed');
  app.innerHTML = `<div class="stats"><div class="stat"><b>${open.length}</b><span>open tasks</span></div><div class="stat"><b>${people.size}</b><span>instructors working</span></div>
    <div class="stat"><b>${week}</b><span>updates this week</span></div><div class="stat ${blocked+overdue ? 'alert' : ''}"><b>${blocked+overdue}</b><span>${blocked} blocked · ${overdue} overdue</span></div></div>
    <div class="cols"><div>${open.length ? open.map(taskCard).join('') : `<div class="empty"><img src="${MASCOT}" alt=""><h2>No open tasks</h2><p>${admin ? 'Create the first task with “New task”.' : 'Your lead has not created a task yet.'}</p></div>`}
    ${closed.length ? `<details><summary class="muted" style="cursor:pointer;margin:8px 0">Closed tasks (${closed.length})</summary>${closed.map(taskCard).join('')}</details>` : ''}</div>${feedHtml(updates,'Latest updates')}</div>`;
}

function renderMine(){
  const mine = tasks.filter(t => asg(t).includes(me) && t.status !== 'closed'), others = [];
  app.innerHTML = `<h2 style="font-size:26px;margin-bottom:6px">My tasks</h2><p class="muted" style="margin-top:0">Open a task to tick items, set your status and send an update.</p>
  ${mine.length ? mine.map(t => { const p = pct(t,me), s = stateOf(t,me); return `<div class="card"><a class="title" href="#task-${esc(t.id)}"><h2>${esc(t.title)}</h2></a><div class="meta">${t.due ? 'due '+esc(t.due) : 'no due date'} ${late(t) ? '<span class="chip late">Overdue</span>' : ''}</div>
    <div class="row" style="grid-template-columns:minmax(0,1fr) 140px"><div class="bar"><i style="width:${p}%"></i></div><span class="chip ${s}">${p}% · ${esc(STATES[s])}</span></div>
    <div class="actions"><a class="btn" style="text-decoration:none;display:inline-flex;align-items:center" href="#task-${esc(t.id)}">Update progress</a></div></div>`; }).join('') : `<div class="empty"><img src="${MASCOT}" alt=""><p>You have no tasks yet. New tasks assigned to you will appear here.</p></div>`}
  ${others.length ? `<h3 style="margin:22px 0 8px">Other open tasks</h3>${others.map(t => `<div class="card"><a class="title" href="#task-${esc(t.id)}"><h2>${esc(t.title)}</h2></a><div class="meta">${asg(t).length} assigned · open it to join</div></div>`).join('')}` : ''}`;
}

function renderTask(t){
  if (!t){ app.innerHTML = '<div class="empty"><p>This task was not found. It may have been deleted.</p><p><a href="#dashboard">Back to dashboard</a></p></div>'; return; }
  const a = asg(t), isA = a.includes(me), p = progress[key(t.id,me)] || {}, items = t.items || [], myP = isA ? pct(t,me) : 0;
  const mine = isA ? `<div class="box"><h3>My progress: ${myP}%</h3><div class="bar" style="margin-bottom:8px"><i style="width:${myP}%"></i></div>
     ${items.map(i => `<label class="check"><input type="checkbox" data-item="${esc(i.id)}" ${p.done && p.done[i.id] ? 'checked' : ''}><span>${esc(i.label)}</span></label>`).join('')}
     <label class="muted" for="st" style="display:block;margin-top:12px;font-weight:600">My status</label><select id="st">${Object.entries(STATES).map(([k,v]) => `<option value="${k}" ${stateOf(t,me)===k ? 'selected' : ''}>${v}</option>`).join('')}</select>
     <label class="muted" for="msg" style="display:block;margin-top:12px;font-weight:600">Send an update</label><textarea id="msg" rows="3" placeholder="What did you practise? Any problem or question?"></textarea>
     <div class="actions"><button class="btn" id="send">Send update</button></div></div>`
    : '';
  const matrix = a.length && items.length ? `<div class="box"><h3>Team checklist</h3><div class="matrix"><table><tr><th>Item</th>${a.map(u => `<th>${esc(nm(u))}</th>`).join('')}</tr>
    ${items.map(i => `<tr><td>${esc(i.label)}</td>${a.map(u => { const q = progress[key(t.id,u)]; return `<td class="c">${q && q.done && q.done[i.id] ? '✓' : ''}</td>`; }).join('')}</tr>`).join('')}</table></div></div>` : '';
  const lead = admin ? `<div class="box"><h3>Manager tools</h3><div class="actions"><a class="btn ghost" style="text-decoration:none;display:inline-flex;align-items:center" href="#edit-${esc(t.id)}">Edit task & people</a>
    <button class="btn ghost" id="close">${t.status==='closed' ? 'Reopen' : 'Close task'}</button><button class="btn warn" id="del">Delete</button></div><p class="muted" id="delq" hidden>Delete this task and all its progress? <button class="btn warn" id="delyes">Yes, delete</button></p></div>` : '';
  app.innerHTML = `<p><a href="#dashboard" class="muted">← Dashboard</a></p><h2 style="font-size:clamp(24px,4vw,34px)">${esc(t.title)}</h2>
    <p class="muted">${t.due ? 'Due '+esc(t.due) : 'No due date'} ${late(t) ? '<span class="chip late">Overdue</span>' : ''} ${t.status==='closed' ? '<span class="chip done">Closed</span>' : ''}</p>
    ${t.descr ? `<p style="white-space:pre-wrap;max-width:70ch">${esc(t.descr)}</p>` : ''}
    <div class="detail"><div>${mine}<div class="box"><h3>Team progress</h3>${personRows(t)}</div>${matrix}${lead}</div>${feedHtml(updates.filter(u => u.task_id === t.id),'Updates on this task')}</div>`;
  if (isA){
    app.querySelectorAll('input[data-item]').forEach(c => c.addEventListener('change', () => saveProgress(t, {item:c.dataset.item, val:c.checked})));
    $('#st').addEventListener('change', e => saveProgress(t, {state:e.target.value}, true));
    $('#send').addEventListener('click', () => sendUpdate(t));
  }
  if (admin){
    $('#close').addEventListener('click', () => rpc('admin_save_task', {p_task:{...t, status: t.status==='closed' ? 'open' : 'closed'}}).then(() => toast('Saved')).catch(() => toast('Could not save')));
    $('#del').addEventListener('click', () => { $('#delq').hidden = false; });
    $('#delyes').addEventListener('click', () => rpc('admin_delete_task', {p_id:t.id}).then(() => { location.hash = '#dashboard'; toast('Task deleted'); }).catch(() => toast('Could not delete')));
  }
}

let chain = Promise.resolve();
function saveProgress(t, ch, announce){ chain = chain.then(async () => {
  const cur = progress[key(t.id,me)] || {done:{}, state:'todo'}; const done = {...(cur.done||{})}; let state = cur.state || 'todo';
  if (ch.item){ if (ch.val) done[ch.item] = true; else delete done[ch.item]; if (state === 'todo') state = 'doing'; }
  if (ch.state) state = ch.state;
  const n = (t.items||[]).length; if (ch.item && n && (t.items||[]).every(i => done[i.id])) state = 'done';
  try { await rpc('save_progress', {p_task:t.id, p_done:done, p_state:state});
    if (announce) await rpc('add_update', {p_task:t.id, p_text:'', p_state:state, p_pct:pct(t,me)});
    toast('Progress saved'); } catch(e){ toast('Could not save. Sign out and sign in again.'); render(); } }); }

async function sendUpdate(t){ const m = $('#msg').value.trim(); if (!m){ toast('Write a short update first'); return; }
  const b = $('#send'); b.disabled = true;
  try { await rpc('add_update', {p_task:t.id, p_text:m, p_state:stateOf(t,me), p_pct:pct(t,me)}); toast('Update sent'); } catch(e){ toast('Could not send. Sign out and sign in again.'); b.disabled = false; } }

function renderForm(t){
  const chosen = new Set(t ? asg(t) : []);
  app.innerHTML = `<form class="form" id="f"><h2 style="font-size:24px">${t ? 'Edit task' : 'New task'}</h2>
    <label for="ft">Task title</label><input id="ft" required maxlength="140" value="${esc(t ? t.title : '')}" placeholder="e.g. Practise PRO Level 1 sessions">
    <label for="fd">Description and instructions</label><textarea id="fd" rows="4" placeholder="What should instructors do, and how should they report?">${esc(t ? t.descr : '')}</textarea>
    <label for="fdue">Due date</label><input id="fdue" type="date" value="${esc(t && t.due ? t.due : '')}">
    <label for="fi">Checklist (one item per line)</label><textarea id="fi" rows="8" placeholder="Session 1: run all code and tasks&#10;Session 2: ...">${esc(t ? (t.items||[]).map(i => i.label).join('\n') : '')}</textarea>
    <label>Assign people</label><div class="picks">${members.filter(m => m.active && (role === 'owner' || m.role !== 'owner')).map(m => `<label class="pick"><input type="checkbox" data-id="${esc(m.id)}" ${chosen.has(m.id) ? 'checked' : ''}>${esc(m.name)}${m.role !== 'instructor' ? ' <small class="muted">('+esc(m.role)+')</small>' : ''}</label>`).join('')}</div>
    <p class="muted">Only the people you tick can see this task. Add new people on the Team page.</p>
    <div class="actions"><button class="btn" type="submit">${t ? 'Save changes' : 'Create task'}</button><a class="btn ghost" style="text-decoration:none;display:inline-flex;align-items:center" href="${t ? '#task-'+esc(t.id) : '#dashboard'}">Cancel</a></div></form>`;
  $('#f').addEventListener('submit', async e => { e.preventDefault(); const title = $('#ft').value.trim(); if (!title) return;
    const old = new Map(((t && t.items) || []).map(i => [i.label, i.id]));
    const items = $('#fi').value.split('\n').map(s => s.trim()).filter(Boolean).map(l => ({id: old.get(l) || crypto.randomUUID().slice(0,8), label: l.slice(0,200)}));
    const assignees = [...app.querySelectorAll('.picks input:checked')].map(c => c.dataset.id);
    const id = t ? t.id : crypto.randomUUID();
    try { await rpc('admin_save_task', {p_task:{id, title:title.slice(0,140), descr:$('#fd').value.trim().slice(0,3000), due:$('#fdue').value, items, assignees, status: t ? t.status : 'open'}});
      toast(t ? 'Task saved' : 'Task created'); location.hash = '#task-'+id; } catch(err){ toast('Could not save the task'); } });
}

function renderPin(){
  app.innerHTML = `<form class="form" id="pf" style="max-width:440px"><h2 style="font-size:24px">Change my PIN</h2>
    <label for="p0">Current PIN</label><input id="p0" type="password" inputmode="numeric" required autocomplete="current-password">
    <label for="p1">New PIN (at least 4 digits)</label><input id="p1" type="password" inputmode="numeric" required autocomplete="new-password">
    <label for="p2">Repeat new PIN</label><input id="p2" type="password" inputmode="numeric" required autocomplete="new-password">
    <div class="actions"><button class="btn" type="submit">Save new PIN</button><a class="btn ghost" style="text-decoration:none;display:inline-flex;align-items:center" href="#mine">Cancel</a></div><div class="err" id="pe"></div></form>`;
  $('#pf').addEventListener('submit', async e => { e.preventDefault(); const c = $('#p0').value.trim(), n = $('#p1').value.trim();
    if (n.length < 4){ $('#pe').textContent = 'The new PIN needs at least 4 digits.'; return; }
    if (n !== $('#p2').value.trim()){ $('#pe').textContent = 'The two new PINs are different.'; return; }
    const { error } = await sb.rpc('change_my_pin', {p_me: me, p_pin: c, p_new_pin: n});
    if (error){ $('#pe').textContent = /wrong/i.test(error.message) ? 'Your current PIN is wrong.' : error.message; return; }
    pin = n; saveSession(); toast('Your PIN was changed'); location.hash = admin ? '#dashboard' : '#mine'; });
}

function renderTeam(){
  const canEdit = m => owner || m.role === 'instructor';
  const roleSel = (cls, cur, i) => `<select class="${cls}" ${i !== undefined ? `data-i="${i}"` : ''}>${['instructor','admin','lead','owner'].map(r => `<option value="${r}" ${cur===r?'selected':''}>${r}</option>`).join('')}</select>`;
  app.innerHTML = `<div class="form" style="max-width:820px"><h2 style="font-size:24px">Team</h2><p class="muted">Each person signs in with their own name and PIN. Instructors only see tasks assigned to them.${owner ? ' As owner you can change roles, rename, reset PINs, remove or delete anyone.' : ' You can add, remove and reset PINs for instructors.'}</p>
    <div class="team">${members.map((m,i) => `<div class="tm ${m.active ? '' : 'off'}"><b>${esc(m.name)}${m.id === me ? ' <small class="muted">(you)</small>' : ''}</b>
      ${owner ? roleSel('rsel', m.role, i) : `<span class="chip">${esc(m.role)}</span>`}${m.active ? '' : '<span class="muted">removed</span>'}
      ${owner ? `<button class="btn ghost sm" data-ren="${i}">Rename</button>` : ''}
      ${canEdit(m) ? `<button class="btn ghost sm" data-pin="${i}">New PIN</button>` : ''}
      ${canEdit(m) && m.id !== me ? `<button class="btn ghost sm" data-tog="${i}">${m.active ? 'Remove' : 'Restore'}</button>` : ''}
      ${owner && m.id !== me ? `<button class="btn warn sm" data-del="${i}">Delete</button>` : ''}</div>`).join('')}</div>
    <p class="muted">“Remove” hides a person from the sign-in list and keeps their history. “Delete” erases the person with all their progress and updates.</p>
    <h3 style="margin-top:20px">Add a person</h3>
    <label for="nn">Name</label><input id="nn" maxlength="60" placeholder="Name">
    <label for="np">PIN (at least 4 digits)</label><input id="np" inputmode="numeric" maxlength="12" placeholder="e.g. 2026">
    ${owner ? '<label for="nr">Role</label>'+roleSel('', 'instructor').replace('<select class=""', '<select id="nr"') : ''}
    <div class="actions"><button class="btn" id="add">Add person</button></div></div>`;
  const fail = e => toast((e && e.message) || 'Could not save');
  const save = (m, extra, msg) => rpc('admin_save_member', {p_name:m.name, p_active:m.active, p_role:m.role, p_new_pin:'', ...extra}).then(() => toast(msg)).catch(fail);
  app.querySelectorAll('.rsel').forEach(sel => sel.addEventListener('change', () => { const m = members[+sel.dataset.i];
    rpc('owner_update_member', {p_id:m.id, p_name:m.name, p_role:sel.value}).then(() => toast(m.name+' is now '+sel.value)).catch(e => { fail(e); render(); }); }));
  app.querySelectorAll('[data-ren]').forEach(b => b.addEventListener('click', () => { const m = members[+b.dataset.ren];
    const n = (prompt('New name for '+m.name, m.name) || '').trim(); if (!n || n === m.name) return;
    rpc('owner_update_member', {p_id:m.id, p_name:n, p_role:m.role}).then(() => toast('Renamed to '+n)).catch(fail); }));
  app.querySelectorAll('[data-tog]').forEach(b => b.addEventListener('click', () => { const m = members[+b.dataset.tog]; save(m, {p_active:!m.active}, m.active ? m.name+' removed from the sign-in list' : m.name+' restored'); }));
  app.querySelectorAll('[data-pin]').forEach(b => b.addEventListener('click', () => { const m = members[+b.dataset.pin];
    const p = (prompt('New PIN for '+m.name+' (at least 4 digits)') || '').trim(); if (!p) return;
    if (p.length < 4){ toast('PIN must be at least 4 digits'); return; }
    rpc('admin_save_member', {p_name:m.name, p_active:m.active, p_role:m.role, p_new_pin:p}).then(() => { if (m.id === me){ pin = p; saveSession(); } toast(m.id === me ? 'Your PIN was changed' : m.name+'’s PIN changed'); }).catch(fail); }));
  app.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => { const m = members[+b.dataset.del];
    if (!b.dataset.sure){ b.dataset.sure = 1; b.textContent = 'Click again: delete '+m.name+' and all their history'; return; }
    rpc('owner_delete_member', {p_id:m.id}).then(() => toast(m.name+' deleted')).catch(fail); }));
  $('#add').addEventListener('click', () => { const n = $('#nn').value.trim(), p = $('#np').value.trim(); if (!n || p.length < 4){ toast('Enter a name and a PIN of at least 4 digits'); return; }
    rpc('admin_save_member', {p_name:n, p_active:true, p_role: owner ? $('#nr').value : 'instructor', p_new_pin:p}).then(() => toast(n+' added')).catch(fail); });
}


// ---------- schedule (timetable) ----------
const SC = { week:null, data:null, at:0, key:'', mode:null, filter:'', formOpen:false, loading:false };
const KINDS = ['BricQ Motion','Quarky','SPIKE Essential','SPIKE Prime','Arduino','3D Printing','Competition'];
const COMPS = ['VEX','FLL','Codeavour','WRO'];
const I18 = window.I18N || {days:['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'], short:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], months:['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'], am:'AM', pm:'PM'};
const DAYN = I18.days, DSH = I18.short, MON = I18.months;
const ymd = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const pd = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate()+n); return ymd(d); };
const satOf = s => { const d = pd(s); return addD(s, -((d.getDay()+1) % 7)); };   // weeks start on Saturday
const t12 = t => { if (!t) return ''; let [h,m] = t.slice(0,5).split(':').map(Number); const ap = h >= 12 ? I18.pm : I18.am; h = h % 12 || 12; return `${h}:${String(m).padStart(2,'0')} ${ap}`; };
const mins = t => { const [h,m] = t.slice(0,5).split(':').map(Number); return h*60+m; };
const dayLabel = s => { const d = pd(s); return `${DAYN[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`; };
const sName = x => x.kind === 'Competition' ? (x.competition ? x.competition+' competition' : 'Competition') : (x.kind || 'Session');
const sPlace = x => x.place === 'school' ? (x.school || 'School') : 'Academy';
const sCls = x => `ses ${x.place === 'school' ? 'school' : 'academy'} ${x.kind === 'Competition' ? 'comp' : ''} st-${x.status}`;
const tName = id => { const t = SC.data && SC.data.trainers.find(x => x.id === id); return t ? t.name : nm(id); };

async function loadSched(force){
  if (!SC.week) SC.week = satOf(today());
  const k = SC.week;
  if (!force && SC.key === k && Date.now() - SC.at < 20000) return;
  if (SC.loading) return; SC.loading = true;
  try { const { data, error } = await sb.rpc('get_schedule', {p_me: me, p_pin: pin, p_from: k, p_to: addD(k, 6)});
    if (error) throw error; SC.data = data; SC.key = k; SC.at = Date.now(); }
  catch(e){ toast('Could not load the schedule'); }
  finally { SC.loading = false; }
  if (view() === 'schedule' && !SC.formOpen) renderSchedule(true);
}

function renderSchedule(fromLoad){
  if (!SC.week) SC.week = satOf(today());
  if (!fromLoad) loadSched(false);
  if (!SC.data || SC.key !== SC.week){ app.innerHTML = '<div class="empty"><p>Loading the schedule…</p></div>'; return; }
  const D = SC.data, ed = D.editor, all = D.all, amTrainer = D.trainers.some(t => t.id === me);
  if (!SC.mode) SC.mode = all ? (innerWidth < 760 ? 'days' : 'table') : 'mine';
  if (!all) SC.mode = 'mine';
  const days = [...Array(7)].map((_,i) => addD(SC.week, i)), td = today();
  let ses = D.sessions; if (SC.mode === 'mine') ses = ses.filter(x => x.trainer_id === me);
  if (SC.filter && SC.mode !== 'mine') ses = ses.filter(x => x.trainer_id === SC.filter);
  const live = ses.filter(x => x.status !== 'cancelled');
  const hrs = l => Math.round(l.reduce((n,x) => n + mins(x.end_time) - mins(x.start_time), 0) / 6) / 10;
  const unconf = live.filter(x => x.status === 'scheduled' && (x.day < td || (x.day === td && mins(x.end_time) < new Date().getHours()*60 + new Date().getMinutes())));
  const range = `${pd(days[0]).getDate()} ${MON[pd(days[0]).getMonth()]} – ${pd(days[6]).getDate()} ${MON[pd(days[6]).getMonth()]} ${pd(days[6]).getFullYear()}`;
  const tabs = all ? `<div class="tabs"><button data-m="table" class="${SC.mode==='table'?'on':''}">Week table</button><button data-m="days" class="${SC.mode==='days'?'on':''}">By day</button>${amTrainer ? `<button data-m="mine" class="${SC.mode==='mine'?'on':''}">My sessions</button>` : ''}</div>` : '';
  const filt = all && SC.mode !== 'mine' ? `<select id="sf" aria-label="Trainer"><option value="">All trainers</option>${D.trainers.map(t => `<option value="${esc(t.id)}" ${SC.filter===t.id?'selected':''}>${esc(t.name)}</option>`).join('')}</select>` : '';
  const head = `<div class="shead"><div><h2 style="font-size:26px">${SC.mode === 'mine' ? 'My schedule' : 'Schedule'}</h2><p class="muted" style="margin:2px 0 0">${all && !ed ? 'View only. Hanan (admin) adds and changes sessions.' : ed ? 'Click a session to change it, or + to add one.' : 'Your sessions this week. Tick a session when you have given it.'}</p></div>
    ${ed ? '<button class="btn" id="sadd">+ Add session</button>' : ''}</div>
    <div class="wnav"><button class="btn ghost sm" id="wprev" aria-label="Previous week">‹</button><b>${range}</b><button class="btn ghost sm" id="wnext" aria-label="Next week">›</button>
    ${SC.week !== satOf(td) ? '<button class="btn ghost sm" id="wnow">This week</button>' : ''}<span style="flex:1"></span>${tabs}${filt}</div>
    <div class="stats"><div class="stat"><b>${live.length}</b><span>sessions this week</span></div><div class="stat"><b>${hrs(live)}</b><span>teaching hours</span></div>
    <div class="stat"><b>${live.filter(x => x.status === 'done').length}</b><span>marked done</span></div><div class="stat ${unconf.length ? 'alert' : ''}"><b>${unconf.length}</b><span>finished but not ticked</span></div></div>`;
  const card = (x, showT) => `<button class="${sCls(x)}" data-s="${esc(x.id)}"><span class="tm2">${t12(x.start_time)} – ${t12(x.end_time)}</span>
     <b>${esc(sName(x))}${x.series_total ? `<span class="sn">${x.series_no}/${x.series_total}</span>` : ''}</b>${showT ? `<span class="who">${esc(tName(x.trainer_id))}</span>` : ''}<span class="pl">${x.place === 'school' ? '🏫 ' : '🏠 '}${esc(sPlace(x))}</span>
     ${x.notes ? `<span class="nt">${esc(x.notes)}</span>` : ''}${x.status === 'done' ? '<span class="badge ok">✓ Done</span>' : x.status === 'cancelled' ? '<span class="badge no">Cancelled</span>' : ''}</button>`;
  let body = '';
  if (SC.mode === 'table'){
    const tr = D.trainers.filter(t => !SC.filter || t.id === SC.filter);
    body = `<div class="gridwrap"><table class="sgrid"><thead><tr><th>Trainer</th>${days.map(d => `<th class="${d===td?'today':''}">${esc(DSH[pd(d).getDay()])}<small>${pd(d).getDate()} ${MON[pd(d).getMonth()]}</small></th>`).join('')}</tr></thead><tbody>
      ${tr.map(t => { const mine = D.sessions.filter(x => x.trainer_id === t.id && x.status !== 'cancelled');
        return `<tr><th><b>${esc(t.name)}</b><small>${mine.length} session${mine.length===1?'':'s'} · ${hrs(mine)} h</small></th>${days.map(d => `<td class="${d===td?'today':''}">${D.sessions.filter(x => x.trainer_id === t.id && x.day === d).map(x => card(x,false)).join('')}${ed ? `<button class="addc" data-t="${esc(t.id)}" data-d="${d}" aria-label="Add session for ${esc(t.name)} on ${esc(dayLabel(d))}">+</button>` : ''}</td>`).join('')}</tr>`; }).join('')}
      </tbody></table></div>${tr.length ? '' : '<p class="muted">No trainers yet.</p>'}`;
  } else {
    body = `<div class="daylist">${days.map(d => { const l = ses.filter(x => x.day === d);
      return `<section class="dayb ${d===td?'today':''}"><h3>${esc(dayLabel(d))}${d===td ? ' <span class="chip">Today</span>' : ''}</h3>
        ${l.length ? l.map(x => SC.mode === 'mine' ? mineCard(x) : card(x, true)).join('') : '<p class="muted free">No sessions</p>'}
        ${ed ? `<button class="addc wide" data-d="${d}">+ Add session on ${esc(DAYN[pd(d).getDay()])}</button>` : ''}</section>`; }).join('')}</div>`;
  }
  const schools = ed ? `<details class="box" style="margin-top:18px"><summary style="cursor:pointer;font-weight:600;color:var(--dg)">Schools list (${D.schools.length})</summary>
    <div class="team">${D.schools.map((s,i) => `<div class="tm"><b>${esc(s)}</b><button class="btn ghost sm" data-rs="${i}">Remove</button></div>`).join('')}</div>
    <label for="nsch">Add a school</label><div class="actions" style="margin-top:4px"><input id="nsch" maxlength="80" placeholder="School name" style="flex:1"><button class="btn sm" id="asch">Add</button></div></details>` : '';
  app.innerHTML = head + body + schools;

  app.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { SC.mode = b.dataset.m; renderSchedule(true); });
  const sf = $('#sf'); if (sf) sf.onchange = () => { SC.filter = sf.value; renderSchedule(true); };
  $('#wprev').onclick = () => { SC.week = addD(SC.week, -7); renderSchedule(); };
  $('#wnext').onclick = () => { SC.week = addD(SC.week, 7); renderSchedule(); };
  const wn = $('#wnow'); if (wn) wn.onclick = () => { SC.week = satOf(td); renderSchedule(); };
  app.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { const x = D.sessions.find(s => s.id === b.dataset.s); if (ed) sessionForm(x); else sessionInfo(x); });
  app.querySelectorAll('.mark').forEach(b => b.onclick = e => { e.stopPropagation(); markSession(b.dataset.id, b.dataset.to); });
  if (ed){
    $('#sadd').onclick = () => sessionForm(null, {day: days.includes(td) ? td : days[0]});
    app.querySelectorAll('.addc').forEach(b => b.onclick = () => sessionForm(null, {trainer_id: b.dataset.t || SC.filter || '', day: b.dataset.d}));
    app.querySelectorAll('[data-rs]').forEach(b => b.onclick = () => schoolRpc(D.schools[+b.dataset.rs], true));
    $('#asch').onclick = () => { const n = $('#nsch').value.trim(); if (n) schoolRpc(n, false); };
  }
}

function mineCard(x){
  const past = x.day < today() || (x.day === today() && mins(x.end_time) <= new Date().getHours()*60 + new Date().getMinutes());
  return `<div class="${sCls(x)} mine"><span class="tm2">${t12(x.start_time)} – ${t12(x.end_time)}</span><b>${esc(sName(x))}${x.series_total ? `<span class="sn">${x.series_no}/${x.series_total}</span>` : ''}</b>
    <span class="pl">${x.place === 'school' ? '🏫 ' : '🏠 '}${esc(sPlace(x))}</span>${x.notes ? `<span class="nt">${esc(x.notes)}</span>` : ''}
    ${x.status === 'cancelled' ? '<span class="badge no">Cancelled</span>' : x.status === 'done' ? `<span class="badge ok">✓ Done</span> <button class="out mark" data-id="${esc(x.id)}" data-to="scheduled">Undo</button>`
      : `<button class="btn sm mark" data-id="${esc(x.id)}" data-to="done">${past ? 'Mark as done' : 'Mark as done'}</button>`}</div>`;
}

async function markSession(id, to){
  const { error } = await sb.rpc('set_session_status', {p_me: me, p_pin: pin, p_id: id, p_status: to});
  if (error){ toast(error.message || 'Could not save'); return; }
  toast(to === 'done' ? 'Marked as done' : 'Saved'); loadSched(true);
}
async function schoolRpc(name, remove){
  const { error } = await sb.rpc('save_school', {p_me: me, p_pin: pin, p_name: name, p_remove: remove});
  if (error){ toast(error.message || 'Could not save'); return; }
  toast(remove ? 'School removed' : 'School added'); loadSched(true);
}

function overlay(html){
  SC.formOpen = true; const o = document.createElement('div'); o.className = 'ov'; o.innerHTML = `<div class="ovbox" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(o); const close = () => { o.remove(); SC.formOpen = false; renderSchedule(true); };
  o.addEventListener('click', e => { if (e.target === o) close(); }); document.addEventListener('keydown', function k(e){ if (e.key === 'Escape'){ document.removeEventListener('keydown', k); if (document.body.contains(o)) close(); } });
  return {o, close};
}

function sessionInfo(x){
  const {o, close} = overlay(`<h2 style="font-size:22px">${esc(sName(x))}${x.series_total ? ` <span class="sn">${x.series_no}/${x.series_total}</span>` : ''}</h2><p><b>${esc(tName(x.trainer_id))}</b><br>${esc(dayLabel(x.day))} · ${t12(x.start_time)} – ${t12(x.end_time)}<br>${x.place === 'school' ? '🏫 ' : '🏠 '}${esc(sPlace(x))}</p>
    ${x.notes ? `<p style="white-space:pre-wrap">${esc(x.notes)}</p>` : ''}<p>Status: <b>${x.status === 'done' ? 'Done' : x.status === 'cancelled' ? 'Cancelled' : 'Scheduled'}</b></p>
    <div class="actions">${x.trainer_id === me && x.status !== 'cancelled' ? `<button class="btn" id="imk">${x.status === 'done' ? 'Undo done' : 'Mark as done'}</button>` : ''}<button class="btn ghost" id="icl">Close</button></div>`);
  o.querySelector('#icl').onclick = close;
  const mk = o.querySelector('#imk'); if (mk) mk.onclick = () => { close(); markSession(x.id, x.status === 'done' ? 'scheduled' : 'done'); };
}

function sessionForm(x, pre){
  const D = SC.data, v = x || {trainer_id:'', day:today(), start_time:'16:00', end_time:'17:30', place:'academy', school:'', kind:'', competition:'', notes:'', status:'scheduled', ...(pre||{})};
  const kindOther = v.kind && !KINDS.includes(v.kind), compOther = v.competition && !COMPS.includes(v.competition);
  const schoolOther = v.place === 'school' && v.school && !D.schools.includes(v.school);
  const {o, close} = overlay(`<form id="sfm" class="sform"><h2 style="font-size:22px">${x ? 'Edit session' : 'Add session'}</h2>
    <label>Trainer</label><div class="chips" id="ftr">${D.trainers.map(t => `<button type="button" data-v="${esc(t.id)}" class="${v.trainer_id===t.id?'on':''}">${esc(t.name)}</button>`).join('')}</div>
    <div class="three"><div><label for="fday">Date</label><input type="date" id="fday" value="${esc(v.day)}" required></div>
      <div><label for="fst">From</label><input type="time" id="fst" value="${esc(v.start_time.slice(0,5))}" required step="300"></div>
      <div><label for="fen">To</label><input type="time" id="fen" value="${esc(v.end_time.slice(0,5))}" required step="300"></div></div>
    <p class="muted" id="fdl" style="margin:4px 0 0"></p>
    <label>Where</label><div class="chips" id="fpl"><button type="button" data-v="academy" class="${v.place!=='school'?'on':''}">🏠 Academy</button><button type="button" data-v="school" class="${v.place==='school'?'on':''}">🏫 School</button></div>
    <div id="fschw" ${v.place==='school'?'':'hidden'}><label>School</label><div class="chips" id="fsch">${D.schools.map(s => `<button type="button" data-v="${esc(s)}" class="${v.school===s?'on':''}">${esc(s)}</button>`).join('')}<button type="button" data-v="__other" class="${schoolOther?'on':''}">+ Other school</button></div>
      <input id="fscho" maxlength="80" placeholder="New school name (it is added to the list)" value="${schoolOther ? esc(v.school) : ''}" ${schoolOther?'':'hidden'}></div>
    <label>Session</label><div class="chips" id="fk">${KINDS.map(k => `<button type="button" data-v="${esc(k)}" class="${v.kind===k?'on':''}">${esc(k)}</button>`).join('')}<button type="button" data-v="__other" class="${kindOther?'on':''}">Other…</button></div>
    <input id="fko" maxlength="80" placeholder="Session name" value="${kindOther ? esc(v.kind) : ''}" ${kindOther?'':'hidden'}>
    <div id="fcw" ${v.kind==='Competition'?'':'hidden'}><label>Competition</label><div class="chips" id="fc">${COMPS.map(k => `<button type="button" data-v="${esc(k)}" class="${v.competition===k?'on':''}">${esc(k)}</button>`).join('')}<button type="button" data-v="__other" class="${compOther?'on':''}">Other…</button></div>
      <input id="fco" maxlength="80" placeholder="Competition name" value="${compOther ? esc(v.competition) : ''}" ${compOther?'':'hidden'}></div>
    <label for="fno">Notes (optional)</label><input id="fno" maxlength="500" placeholder="Group, level, room, parent contact…" value="${esc(v.notes)}">
    ${x ? `<label for="fsta">Status</label><select id="fsta">${[['scheduled','Scheduled'],['done','Done'],['cancelled','Cancelled']].map(([k,l]) => `<option value="${k}" ${v.status===k?'selected':''}>${l}</option>`).join('')}</select>`
        : `<label>How many sessions?</label><div class="chips" id="frp"></div>
           <div id="frpx" hidden><label>Days of the week</label><div class="chips days" id="fwd">${[6,0,1,2,3,4,5].map(w => `<button type="button" data-v="${w}">${esc(DSH[w])}</button>`).join('')}</div>
           <label for="fcnt">Number of sessions</label><input id="fcnt" type="number" min="1" max="80" value="1" inputmode="numeric" style="max-width:140px"></div>
           <div class="rsum" id="frs"></div>`}
    <div class="err" id="fer"></div>
    <div class="actions"><button class="btn" type="submit" id="fsave">${x ? 'Save changes' : 'Add session'}</button><button class="btn ghost" type="button" id="fcan">Cancel</button>
      ${x ? `<span style="flex:1"></span><button class="btn warn" type="button" id="fdel">Delete</button>${x.series ? '<button class="btn warn" type="button" id="fdelf">Delete this and later weeks</button>' : ''}` : ''}</div></form>`);
  const q = s => o.querySelector(s);
  const pick = (id, cb) => q(id).querySelectorAll('button').forEach(b => b.onclick = () => { q(id).querySelectorAll('button').forEach(c => c.classList.toggle('on', c === b)); cb && cb(b.dataset.v); });
  const val = id => { const b = q(id+' button.on'); return b ? b.dataset.v : ''; };
  pick('#ftr'); pick('#fpl', p => { q('#fschw').hidden = p !== 'school'; });
  pick('#fsch', s => { q('#fscho').hidden = s !== '__other'; if (s === '__other') q('#fscho').focus(); });
  pick('#fk', k => { q('#fko').hidden = k !== '__other'; q('#fcw').hidden = k !== 'Competition'; if (k === '__other') q('#fko').focus(); });
  pick('#fc', c => { q('#fco').hidden = c !== '__other'; if (c === '__other') q('#fco').focus(); });
  const dl = () => { const d = q('#fday').value; q('#fdl').textContent = d ? dayLabel(d) : ''; }; q('#fday').oninput = dl; dl();
  q('#fst').onchange = () => { const s = q('#fst').value, e = q('#fen').value; if (s && (!e || e <= s)){ const m = Math.min(mins(s)+90, 23*60+55); q('#fen').value = `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`; } };
  q('#fcan').onclick = close;
  // ---- how many sessions (presets) ----
  const PRE = {
    academy: [['one',1,1,'Only this day'],['a6x2',6,2,'6 sessions · twice a week'],['a6x1',6,1,'6 sessions · once a week'],['a4x1',4,1,'4 sessions · once a week (1 month)'],['custom',0,0,'Custom']],
    school:  [['one',1,1,'Only this day'],['m1',4,1,'Monthly · once a week (4)'],['m2',8,2,'Monthly · twice a week (8)'],['h1',6,1,'Half semester · once a week (6)'],['h2',12,2,'Half semester · twice a week (12)'],['f1',12,1,'Full semester · once a week (12)'],['f2',24,2,'Full semester · twice a week (24)'],['custom',0,0,'Custom']]
  };
  let rp = 'one';
  const wdOf = d => pd(d).getDay();
  const selDays = () => [...o.querySelectorAll('#fwd button.on')].map(b => +b.dataset.v);
  const setDays = ws => o.querySelectorAll('#fwd button').forEach(b => b.classList.toggle('on', ws.includes(+b.dataset.v)));
  const genDates = () => { const d0 = q('#fday').value; if (!d0) return []; const n = rp === 'one' ? 1 : Math.max(1, Math.min(80, +q('#fcnt').value || 1));
    if (n === 1) return [d0]; const ws = selDays(); if (!ws.length) return [d0]; const out = []; let d = d0;
    for (let i = 0; i < 600 && out.length < n; i++){ if (ws.includes(wdOf(d))) out.push(d); d = addD(d, 1); } return out; };
  const summary = () => { if (!q('#frs')) return; const ds = genDates();
    q('#frs').innerHTML = ds.length <= 1 ? `<b>1 session</b> · ${esc(ds[0] ? dayLabel(ds[0]) : '')}`
      : `<b>${ds.length} sessions</b> · ${esc(dayLabel(ds[0]))} → ${esc(dayLabel(ds[ds.length-1]))}<div class="dl">${ds.map((d,i) => `<span>${i+1}. ${esc(dayLabel(d))}</span>`).join('')}</div>`; };
  const drawPresets = () => { if (!q('#frp')) return; const list = PRE[val('#fpl') === 'school' ? 'school' : 'academy'];
    if (!list.some(p => p[0] === rp)) rp = 'one';
    q('#frp').innerHTML = list.map(p => `<button type="button" data-v="${p[0]}" class="${p[0]===rp?'on':''}">${esc(p[3])}</button>`).join('');
    q('#frp').querySelectorAll('button').forEach(b => b.onclick = () => { rp = b.dataset.v; q('#frp').querySelectorAll('button').forEach(c => c.classList.toggle('on', c === b));
      const p = list.find(x => x[0] === rp); q('#frpx').hidden = rp === 'one';
      if (rp !== 'one'){ const w = wdOf(q('#fday').value || today());
        if (p[1]) q('#fcnt').value = p[1];
        const freq = p[2] || selDays().length || 1;
        setDays(freq === 2 ? [w, (w + 3) % 7] : [w]); }
      summary(); }); };
  if (q('#frp')){
    drawPresets(); summary();
    o.querySelectorAll('#fwd button').forEach(b => b.onclick = () => { if (+b.dataset.v === wdOf(q('#fday').value) && b.classList.contains('on')) return; b.classList.toggle('on'); summary(); });
    q('#fcnt').oninput = summary;
    q('#fday').addEventListener('input', () => { if (rp !== 'one'){ const w = wdOf(q('#fday').value); if (!selDays().includes(w)){ const ws = selDays(); ws[0] = w; setDays(ws); } } summary(); });
    q('#fpl').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { drawPresets(); q('#frpx').hidden = rp === 'one'; summary(); }));
  }
  let warned = false;
  q('#sfm').onsubmit = async e => { e.preventDefault(); const er = q('#fer'); er.textContent = '';
    const s = { id: x ? x.id : '', trainer_id: val('#ftr'), day: q('#fday').value, start_time: q('#fst').value, end_time: q('#fen').value, place: val('#fpl') || 'academy',
      school: val('#fsch') === '__other' ? q('#fscho').value.trim() : val('#fsch'), kind: val('#fk') === '__other' ? q('#fko').value.trim() : val('#fk'),
      competition: val('#fk') === 'Competition' ? (val('#fc') === '__other' ? q('#fco').value.trim() : val('#fc')) : '', notes: q('#fno').value.trim(), status: x ? q('#fsta').value : 'scheduled' };
    if (!s.trainer_id){ er.textContent = 'Choose a trainer.'; return; }
    if (!s.day || !s.start_time || !s.end_time){ er.textContent = 'Choose the date and time.'; return; }
    if (s.end_time <= s.start_time){ er.textContent = 'The end time must be after the start time.'; return; }
    if (s.place === 'school' && !s.school){ er.textContent = 'Choose the school.'; return; }
    if (s.place !== 'school') s.school = '';
    const clash = D.sessions.find(y => y.id !== s.id && y.trainer_id === s.trainer_id && y.day === s.day && y.status !== 'cancelled' && mins(y.start_time) < mins(s.end_time) && mins(s.start_time) < mins(y.end_time));
    if (clash && !warned){ warned = true; er.textContent = `${tName(s.trainer_id)} already has ${sName(clash)} at ${t12(clash.start_time)} – ${t12(clash.end_time)} that day. Press save again to keep both.`; return; }
    const b = q('#fsave'); b.disabled = true;
    const ds = x ? [s.day] : genDates();
    const { error } = ds.length > 1 ? await sb.rpc('save_sessions', {p_me: me, p_pin: pin, p_s: s, p_days: ds})
                                    : await sb.rpc('save_session', {p_me: me, p_pin: pin, p_s: s, p_repeat_weeks: 1});
    if (error){ er.textContent = error.message || 'Could not save'; b.disabled = false; return; }
    toast(x ? 'Session saved' : ds.length > 1 ? `${ds.length} sessions added` : 'Session added');
    if (s.day < SC.week || s.day > addD(SC.week, 6)) SC.week = satOf(s.day);
    o.remove(); SC.formOpen = false; SC.at = 0; loadSched(true); };
  const del = async following => { const { error } = await sb.rpc('delete_session', {p_me: me, p_pin: pin, p_id: x.id, p_following: following});
    if (error){ q('#fer').textContent = error.message; return; } toast(following ? 'Sessions deleted' : 'Session deleted'); o.remove(); SC.formOpen = false; loadSched(true); };
  if (x){
    const d1 = q('#fdel'); d1.onclick = () => { if (d1.dataset.sure) return del(false); d1.dataset.sure = 1; d1.textContent = 'Click again to delete'; };
    const d2 = q('#fdelf'); if (d2) d2.onclick = () => { if (d2.dataset.sure) return del(true); d2.dataset.sure = 1; d2.textContent = 'Click again: delete this and later weeks'; };
  }
}

// ---------- start ----------
window.addEventListener('hashchange', render);
if (!window.supabase || !CFG.SUPABASE_URL || CFG.SUPABASE_URL.startsWith('PASTE')){
  app.innerHTML = '<div class="empty"><h2>Setup needed</h2><p>Add your Supabase URL and anon key in <b>config.js</b>, then reload.</p></div>';
} else {
  sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
  loadSession();
  loadAll().catch(() => { app.innerHTML = '<div class="empty"><p>Could not reach the database. Check your connection, or that setup.sql was run in Supabase.</p></div>'; });
  setInterval(() => { if (document.visibilityState !== 'visible' || SC.formOpen) return; if (view() === 'schedule' && me) { loadSched(false); return; } if (!document.activeElement.matches('textarea,input[type=text],input:not([type])')) loadAll().catch(() => {}); }, (CFG.REFRESH_SECONDS || 15) * 1000);
}
})();
