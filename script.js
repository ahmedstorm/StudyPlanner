let state = {
  subjects: [],
  tasks: [],
  days: 7,
  plan: [],
};

const LS_KEY = 'study_planner_v1';

function save() {
  localStorage.setItem(LS_KEY, JSON.stringify(state));
}

function load() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) state = Object.assign(state, JSON.parse(raw));
  } catch (e) { console.warn('load failed', e); }
}

let nextId = 1;
function newId() { return nextId++; }
function fixIdCounter() {
  let max = 0;
  state.subjects.forEach(s => { if (s.id > max) max = s.id; });
  state.tasks.forEach(t => { if (t.id > max) max = t.id; });
  nextId = max + 1;
}

function canAdd(diff3Today, subj) {
  if (subj.diff !== 3) return true;
  if (diff3Today.size === 0) return true;
  if (diff3Today.has(subj.id)) return true;
  return false;
}

function buildPlan() {
  const days = Math.max(1, state.days);
  const dayPlan = Array.from({ length: days }, () => ({ subjects: [], tasks: [] }));

  const queue = state.subjects
    .map(s => ({ ...s, left: s.total - s.done }))
    .filter(s => s.left > 0)
    .sort((a, b) => b.diff - a.diff || b.left - a.left);

  const totalLeft = queue.reduce((a, s) => a + s.left, 0);

  if (totalLeft > 0) {
    const base = Math.floor(totalLeft / days);
    const extra = totalLeft % days;
    let qIdx = 0;

    for (let d = 0; d < days; d++) {
      const need = base + (d < extra ? 1 : 0);
      let placed = 0;
      const diff3Today = new Set();

      while (placed < need) {
        let picked = null;
        for (let k = 0; k < queue.length; k++) {
          const s = queue[(qIdx + k) % queue.length];
          if (s.left > 0 && canAdd(diff3Today, s)) {
            picked = s;
            qIdx = (qIdx + k + 1) % queue.length;
            break;
          }
        }
        if (!picked) {
          picked = queue.find(s => s.left > 0);
          if (!picked) break;
          qIdx = (queue.indexOf(picked) + 1) % queue.length;
        }

        const existing = dayPlan[d].subjects.find(e => e.id === picked.id);
        if (existing) existing.count++;
        else dayPlan[d].subjects.push({ id: picked.id, count: 1 });

        picked.left--;
        if (picked.diff === 3) diff3Today.add(picked.id);
        placed++;
      }
    }
  }

  const undone = state.tasks.filter(t => !t.done).sort((a, b) => b.prio - a.prio);
  const loads = dayPlan.map((dp, i) => ({
    i,
    count: dp.subjects.reduce((a, e) => a + e.count, 0),
    tasks: 0,
  }));

  for (const t of undone) {
    loads.sort((a, b) => (a.count + a.tasks * 0.5) - (b.count + b.tasks * 0.5));
    const target = loads[0];
    dayPlan[target.i].tasks.push(t.id);
    target.tasks++;
  }

  state.plan = dayPlan;
}

function addSubject() {
  const name = document.getElementById('subjName').value.trim();
  const total = parseInt(document.getElementById('subjLessons').value) || 0;
  const diff = parseInt(document.getElementById('subjDiff').value);
  if (!name || total < 1) return;

  state.subjects.push({ id: newId(), name, total, done: 0, diff });
  document.getElementById('subjName').value = '';
  document.getElementById('subjLessons').value = '5';
  rebuild();
}

function addTask() {
  const name = document.getElementById('taskName').value.trim();
  const prio = parseInt(document.getElementById('taskPrio').value);
  if (!name) return;

  state.tasks.push({ id: newId(), name, prio, done: false });
  document.getElementById('taskName').value = '';
  rebuild();
}

function deleteSubject(id) {
  state.subjects = state.subjects.filter(s => s.id !== id);
  rebuild();
}

function deleteTask(id) {
  state.tasks = state.tasks.filter(t => t.id !== id);
  rebuild();
}

function markLessonDone(dayIdx, subjId) {
  const day = state.plan[dayIdx];
  if (!day) return;
  const entry = day.subjects.find(e => e.id === subjId);
  if (!entry) return;
  const subj = state.subjects.find(s => s.id === subjId);
  if (!subj) return;

  entry.count--;
  subj.done++;
  if (entry.count <= 0) {
    day.subjects = day.subjects.filter(e => e.id !== subjId);
  }
  save();
  render();
}

function markTaskDone(dayIdx, taskId) {
  const day = state.plan[dayIdx];
  if (!day) return;
  const task = state.tasks.find(t => t.id === taskId);
  if (!task) return;

  task.done = true;
  day.tasks = day.tasks.filter(id => id !== taskId);
  save();
  render();
}

function rebuild() {
  buildPlan();
  save();
  render();
}

function diffLabel(d) { return d === 1 ? 'Easy' : d === 2 ? 'Medium' : 'Hard'; }
function prioLabel(p) { return p === 1 ? 'Normal' : p === 2 ? 'Important' : 'Urgent'; }

function esc(s) {
  return String(s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderProgress() {
  const totalLessons = state.subjects.reduce((a, s) => a + s.total, 0);
  const doneLessons = state.subjects.reduce((a, s) => a + s.done, 0);
  const pct = totalLessons > 0 ? Math.round(doneLessons / totalLessons * 100) : 0;

  document.getElementById('progressFill').style.width = pct + '%';
  document.getElementById('progressLabel').textContent = pct + '%';
  document.getElementById('doneLabel').textContent = doneLessons + ' / ' + totalLessons + ' lessons';
  document.getElementById('daysLabel').textContent = state.days + ' days';
}

function renderSubjects() {
  const el = document.getElementById('subjList');
  if (state.subjects.length === 0) {
    el.innerHTML = '<div class="empty">No subjects yet.</div>';
    return;
  }
  el.innerHTML = state.subjects.map(s => {
    const left = s.total - s.done;
    const complete = left <= 0;
    return `
      <div class="item ${complete ? 'done' : ''}">
        <div class="item-info">
          <div class="item-name">${esc(s.name)}
            <span class="badge d${s.diff}">${diffLabel(s.diff)}</span>
          </div>
          <div class="item-meta">${s.done}/${s.total} lessons${complete ? ' • Done ✓' : ` • ${left} left`}</div>
        </div>
        <button class="danger" onclick="deleteSubject(${s.id})">Delete</button>
      </div>`;
  }).join('');
}

function renderTasks() {
  const el = document.getElementById('taskList');
  if (state.tasks.length === 0) {
    el.innerHTML = '<div class="empty">No side tasks yet.</div>';
    return;
  }
  el.innerHTML = state.tasks.map(t => `
    <div class="item ${t.done ? 'done' : ''}">
      <div class="item-info">
        <div class="item-name">${esc(t.name)}
          <span class="badge p${t.prio}">${prioLabel(t.prio)}</span>
        </div>
      </div>
      <button class="danger" onclick="deleteTask(${t.id})">Delete</button>
    </div>`).join('');
}

function renderPlan() {
  const el = document.getElementById('planList');
  if (!state.plan || state.plan.length === 0) {
    el.innerHTML = '<div class="empty">Add subjects or tasks and set the days to get your plan.</div>';
    return;
  }

  el.innerHTML = state.plan.map((day, di) => {
    const hasLessons = day.subjects.length > 0;
    const hasTasks = day.tasks.length > 0;

    if (!hasLessons && !hasTasks) {
      return `<div class="day-card">
        <div class="day-header">
          <span class="day-title">Day ${di + 1}</span>
          <span style="color:var(--muted);font-size:0.8rem">Rest</span>
        </div>
        <div class="day-empty">Nothing here — light day 🌿</div>
      </div>`;
    }

    return `<div class="day-card">
      <div class="day-header"><span class="day-title">Day ${di + 1}</span></div>
      ${day.subjects.map(e => {
        const s = state.subjects.find(x => x.id === e.id);
        if (!s) return '';
        return `<div class="item">
          <div class="item-info">
            <div class="item-name">${esc(s.name)}
              <span class="badge d${s.diff}">${diffLabel(s.diff)}</span>
            </div>
            <div class="item-meta">${e.count} lesson${e.count > 1 ? 's' : ''}</div>
          </div>
          <button class="small done-btn" onclick="markLessonDone(${di}, ${e.id})">Done ✓</button>
        </div>`;
      }).join('')}
      ${day.tasks.map(tid => {
        const t = state.tasks.find(x => x.id === tid);
        if (!t) return '';
        return `<div class="item">
          <div class="item-info">
            <div class="item-name">${esc(t.name)}
              <span class="badge p${t.prio}">${prioLabel(t.prio)}</span>
            </div>
            <div class="item-meta">Side task</div>
          </div>
          <button class="small done-btn" onclick="markTaskDone(${di}, ${tid})">Done ✓</button>
        </div>`;
      }).join('')}
    </div>`;
  }).join('');
}

function render() {
  renderProgress();
  renderSubjects();
  renderTasks();
  renderPlan();
}

document.getElementById('addSubjBtn').onclick = addSubject;
document.getElementById('addTaskBtn').onclick = addTask;
document.getElementById('redistributeBtn').onclick = rebuild;

document.getElementById('daysInput').onchange = (e) => {
  const v = Math.max(1, parseInt(e.target.value) || 1);
  state.days = v;
  e.target.value = v;
  rebuild();
};

document.getElementById('dateInput').onchange = (e) => {
  if (!e.target.value) return;
  const target = new Date(e.target.value);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.ceil((target - today) / 86400000);
  if (diff >= 1) {
    state.days = diff;
    document.getElementById('daysInput').value = diff;
    rebuild();
  } else {
    e.target.value = '';
  }
};

document.getElementById('subjName').addEventListener('keydown', e => { if (e.key === 'Enter') addSubject(); });
document.getElementById('subjLessons').addEventListener('keydown', e => { if (e.key === 'Enter') addSubject(); });
document.getElementById('taskName').addEventListener('keydown', e => { if (e.key === 'Enter') addTask(); });

load();
fixIdCounter();
document.getElementById('daysInput').value = state.days;

if (state.subjects.length > 0 || state.tasks.length > 0) {
  if (!state.plan || state.plan.length !== state.days) {
    buildPlan();
    save();
  }
}

render();