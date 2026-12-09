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
function logout(){ try { localStorage.removeItem('rfl_tasks_session2'); localStorage.removeItem('rfl_tasks_session'); } catch(e){} me = pin = null; setRole(null); tasks = []; progress = {}; updates = []; loadAll().catch(() => render()); }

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
function setNav(v){ $('#nav').hidden = !me; document.querySelectorAll('#nav .lead').forEach(a => a.hidden = !admin);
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
  if (!loaded){ app.innerHTML = '<div class="empty"><p>Loading the team tracker…</p></div>'; return; }
  const v = view(); setNav(v);
  if (!me) return renderLogin();
  if (v === 'new' && admin) return renderForm();
  if (v.startsWith('edit-') && admin) return renderForm(tasks.find(t => t.id === v.slice(5)));
  if (v === 'team' && admin) return renderTeam();
  if (v === 'pin') return renderPin();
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
    me = id; pin = p; setRole(data); saveSession(); location.hash = admin ? '#dashboard' : '#mine'; loaded = false; render(); loadAll().catch(() => toast('Could not load tasks')); });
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
  const roleSel = (cls, cur, i) => `<select class="${cls}" ${i !== undefined ? `data-i="${i}"` : ''}>${['instructor','lead','owner'].map(r => `<option value="${r}" ${cur===r?'selected':''}>${r}</option>`).join('')}</select>`;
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

// ---------- start ----------
window.addEventListener('hashchange', render);
if (!window.supabase || !CFG.SUPABASE_URL || CFG.SUPABASE_URL.startsWith('PASTE')){
  app.innerHTML = '<div class="empty"><h2>Setup needed</h2><p>Add your Supabase URL and anon key in <b>config.js</b>, then reload.</p></div>';
} else {
  sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
  loadSession();
  loadAll().catch(() => { app.innerHTML = '<div class="empty"><p>Could not reach the database. Check your connection, or that setup.sql was run in Supabase.</p></div>'; });
  setInterval(() => { if (document.visibilityState === 'visible' && !document.activeElement.matches('textarea,input[type=text],input:not([type])')) loadAll().catch(() => {}); }, (CFG.REFRESH_SECONDS || 15) * 1000);
}
})();
