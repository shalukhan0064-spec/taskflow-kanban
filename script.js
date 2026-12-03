// TaskFlow
// The tasks array is the single source of truth.
// We never edit cards directly: change the array, save it, then call render().

const STATUSES = ['todo', 'doing', 'done'];
const STATUS_LABELS = { todo: 'To Do', doing: 'In Progress', done: 'Done' };

const STORAGE_KEY = 'taskflow-tasks';
const ACTIVITY_KEY = 'taskflow-activity'; // { 'YYYY-MM-DD': tasks completed that day }
const BADGES_KEY = 'taskflow-badges';
const SEEN_KEY = 'taskflow-seen';
const IMPORT_URL = 'https://jsonplaceholder.typicode.com/todos?_limit=5';
const RING_LENGTH = 263.9; // circumference of the progress ring (2 * PI * 42)

const QUOTES = [
  'Small progress every day leads to big results.',
  'Start small, finish strong.',
  'One task at a time is still progress.',
  'Done is better than perfect.',
  'Clear the next step, then take it.',
  'Momentum beats motivation.',
  "Today's effort makes tomorrow easier.",
  'Progress is built one card at a time.'
];

const BADGES = [
  { id: 'first', icon: '🌱', name: 'First step', desc: 'Complete your first task',
    test: function (s) { return s.totalDone >= 1; } },
  { id: 'five', icon: '⭐', name: 'High five', desc: 'Complete 5 tasks',
    test: function (s) { return s.totalDone >= 5; } },
  { id: 'ten', icon: '🏆', name: 'Ten strong', desc: 'Complete 10 tasks',
    test: function (s) { return s.totalDone >= 10; } },
  { id: 'streak', icon: '🔥', name: 'On a roll', desc: 'Reach a 3-day streak',
    test: function (s) { return s.streak >= 3; } },
  { id: 'clear', icon: '🎯', name: 'Board cleared', desc: 'Finish every task on your board',
    test: function (s) { return s.total > 0 && s.done === s.total; } }
];

// ---------- Page elements ----------

const form = document.getElementById('task-form');
const input = document.getElementById('task-input');
const prioritySelect = document.getElementById('priority-select');
const dueInput = document.getElementById('due-input');
const dueDisplay = document.getElementById('due-display');
const board = document.getElementById('board');
const searchInput = document.getElementById('search-input');
const filterPriority = document.getElementById('filter-priority');
const importBtn = document.getElementById('import-btn');
const clearBtn = document.getElementById('clear-btn');
const message = document.getElementById('message');
const progressBar = document.getElementById('progress-bar');
const progressFill = document.getElementById('progress-fill');
const progressText = document.getElementById('progress-text');
const announcer = document.getElementById('announcer');

const statTotal = document.getElementById('stat-total');
const statDone = document.getElementById('stat-done');
const statPending = document.getElementById('stat-pending');
const streakCount = document.getElementById('streak-count');
const quoteText = document.getElementById('quote-text');
const ringFill = document.getElementById('ring-fill');
const ringPercent = document.getElementById('ring-percent');
const legendDone = document.getElementById('legend-done');
const legendPending = document.getElementById('legend-pending');
const weekBars = document.getElementById('week-bars');
const weekTotal = document.getElementById('week-total');
const badgeList = document.getElementById('badge-list');
const emptyState = document.getElementById('empty-state');
const emptyAdd = document.getElementById('empty-add');
const emptyImport = document.getElementById('empty-import');
const quickstart = document.getElementById('quickstart');

// ---------- Saving and loading ----------

function readJSON(key, fallback) {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch (error) {
    return fallback; // missing, blocked or corrupted: start fresh
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    // Storage can be full or blocked; the app keeps working without saving
  }
}

function saveTasks() {
  writeJSON(STORAGE_KEY, tasks);
}

function loadTasks() {
  const parsed = readJSON(STORAGE_KEY, []);
  if (!Array.isArray(parsed)) return [];
  // Keep only well-formed tasks so bad data can never crash render()
  return parsed.filter(function (task) {
    return task && typeof task.title === 'string' && STATUSES.includes(task.status);
  });
}

let tasks = loadTasks();

let activity = readJSON(ACTIVITY_KEY, {});
if (!activity || typeof activity !== 'object' || Array.isArray(activity)) activity = {};

let unlockedBadges = readJSON(BADGES_KEY, []);
if (!Array.isArray(unlockedBadges)) unlockedBadges = [];

// ---------- Helpers ----------

function capitalise(word) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function showMessage(text, type) {
  message.textContent = text;
  message.className = 'message' + (type ? ' message-' + type : '');
  message.hidden = text === '';
}

// Tell screen reader users what just happened
function announce(text) {
  announcer.textContent = '';
  announcer.textContent = text;
}

// Dates are stored as YYYY-MM-DD (the value of <input type="date">)
function isIsoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function dateToISO(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return date.getFullYear() + '-' + month + '-' + day;
}

function todayISO() {
  return dateToISO(new Date());
}

function daysAgo(n) {
  const date = new Date();
  date.setDate(date.getDate() - n);
  return date;
}

function formatDue(due) {
  if (!isIsoDate(due)) return String(due); // older tasks may hold plain text
  const date = new Date(due + 'T00:00:00');
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function isOverdue(task) {
  return isIsoDate(task.due) && task.status !== 'done' && task.due < todayISO();
}

// ---------- Due date field: shows dd-mm-yyyy ----------
// The real <input type="date"> sits invisibly on top of a text label.
// The label shows "dd-mm-yyyy" until a date is picked, then the picked date.

function updateDueDisplay() {
  let text = 'dd-mm-yyyy';
  let empty = true;
  if (isIsoDate(dueInput.value)) {
    const parts = dueInput.value.split('-'); // yyyy-mm-dd
    text = parts[2] + '-' + parts[1] + '-' + parts[0];
    empty = false;
  }
  if (dueDisplay.textContent !== text) dueDisplay.textContent = text;
  dueDisplay.classList.toggle('is-empty', empty);
}

// Phones fire different events depending on the browser, so listen to all of them
['input', 'change', 'blur', 'focus', 'click', 'keyup'].forEach(function (name) {
  dueInput.addEventListener(name, updateDueDisplay);
});

// Safety net: some mobile browsers set the value without firing any event
setInterval(updateDueDisplay, 250);

// Desktop browsers only open the picker from the tiny icon, so open it on click.
// Touch devices already open it natively, so skip them (avoids a double picker).
dueInput.addEventListener('click', function () {
  if (window.matchMedia('(pointer: fine)').matches) {
    try { dueInput.showPicker(); } catch (error) {}
  }
});

// ---------- Activity, streak and badges ----------

function recordActivity(dateKey, change) {
  activity[dateKey] = (activity[dateKey] || 0) + change;
  if (activity[dateKey] <= 0) delete activity[dateKey];
  writeJSON(ACTIVITY_KEY, activity);
}

// Days in a row with at least one completed task.
// The streak stays alive if you completed something yesterday but not yet today.
function computeStreak() {
  let offset = activity[dateToISO(daysAgo(0))] > 0 ? 0 : 1;
  let count = 0;
  while (activity[dateToISO(daysAgo(offset))] > 0) {
    count++;
    offset++;
  }
  return count;
}

function computeStats() {
  const total = tasks.length;
  const done = tasks.filter(function (task) { return task.status === 'done'; }).length;
  const totalDone = Object.keys(activity).reduce(function (sum, key) {
    return sum + activity[key];
  }, 0);
  return { total: total, done: done, pending: total - done, totalDone: totalDone, streak: computeStreak() };
}

function checkBadges(silent) {
  const stats = computeStats();
  const unlocked = [];

  BADGES.forEach(function (badge) {
    if (!unlockedBadges.includes(badge.id) && badge.test(stats)) {
      unlockedBadges.push(badge.id);
      unlocked.push(badge);
    }
  });

  if (unlocked.length > 0) {
    writeJSON(BADGES_KEY, unlockedBadges);
    if (!silent) {
      const names = unlocked.map(function (badge) { return badge.icon + ' ' + badge.name; }).join(', ');
      showMessage('Achievement unlocked: ' + names, 'success');
      announce('Achievement unlocked: ' + unlocked.map(function (b) { return b.name; }).join(', '));
    }
  }
}

// Move a task to another column (used by the buttons and by drag and drop)
function moveTask(task, newStatus, x, y) {
  const oldStatus = task.status;
  if (oldStatus === newStatus) return;

  task.status = newStatus;

  if (newStatus === 'done') {
    task.completedAt = todayISO();
    recordActivity(task.completedAt, 1);
  } else if (oldStatus === 'done' && task.completedAt) {
    recordActivity(task.completedAt, -1);
    delete task.completedAt;
  }

  checkBadges(false);
  saveTasks();
  render();
  announce('Moved "' + task.title + '" to ' + STATUS_LABELS[newStatus]);

  if (newStatus === 'done') celebrate(x, y);
}

// ---------- Confetti ----------

function celebrate(x, y) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const colors = ['#4f78f5', '#8b5cf6', '#2fbf71', '#f5a524', '#ef5da8', '#14b8a6'];

  for (let i = 0; i < 36; i++) {
    const piece = document.createElement('span');
    const angle = Math.random() * Math.PI * 2;
    const distance = 60 + Math.random() * 110;

    piece.className = 'confetti';
    piece.style.left = x + 'px';
    piece.style.top = y + 'px';
    piece.style.background = colors[i % colors.length];
    piece.style.animationDuration = (0.9 + Math.random() * 0.7) + 's';
    piece.style.setProperty('--dx', Math.cos(angle) * distance + 'px');
    piece.style.setProperty('--dy', Math.sin(angle) * distance - 60 + 'px');
    piece.style.setProperty('--rot', Math.round(Math.random() * 720 - 360) + 'deg');

    piece.addEventListener('animationend', function () { piece.remove(); });
    document.body.appendChild(piece);
  }
}

// ---------- Cards ----------

// Build one card element for a task
function createCard(task) {
  const index = STATUSES.indexOf(task.status);

  const card = document.createElement('article');
  card.className = 'task-card';
  card.dataset.id = task.id;
  card.setAttribute('draggable', 'true');
  if (isOverdue(task)) card.classList.add('overdue');

  const title = document.createElement('h3');
  title.className = 'task-title';
  title.textContent = task.title;
  title.title = 'Double-click to edit';

  const meta = document.createElement('div');
  meta.className = 'task-meta';

  const priority = document.createElement('span');
  priority.className = 'priority priority-' + task.priority;
  priority.textContent = capitalise(task.priority || 'medium');
  meta.appendChild(priority);

  if (task.due) {
    const due = document.createElement('span');
    due.className = 'due-date';
    due.textContent = (isOverdue(task) ? 'Overdue · ' : 'Due ') + formatDue(task.due);
    meta.appendChild(due);
  }

  const actions = document.createElement('div');
  actions.className = 'task-actions';

  const left = document.createElement('button');
  left.className = 'action-btn';
  left.dataset.action = 'left';
  left.setAttribute('aria-label', 'Move left');
  left.textContent = '←';
  left.disabled = index === 0;

  const right = document.createElement('button');
  right.className = 'action-btn';
  right.dataset.action = 'right';
  right.setAttribute('aria-label', 'Move right');
  right.textContent = '→';
  right.disabled = index === STATUSES.length - 1;

  const del = document.createElement('button');
  del.className = 'action-btn action-delete';
  del.dataset.action = 'delete';
  del.setAttribute('aria-label', 'Delete task');
  del.textContent = '✕';

  actions.append(left, right, del);
  card.append(title, meta, actions);
  return card;
}

// ---------- Rendering ----------

// Remember which cards are already on screen so only NEW cards animate in
let renderedKeys = new Set();
let hasRendered = false;

// Rebuild the whole board from the tasks array.
// Search and priority filter only change what is shown, never the saved data.
function render() {
  const query = searchInput.value.trim().toLowerCase();
  const priority = filterPriority.value;
  const currentKeys = new Set();

  STATUSES.forEach(function (status) {
    const list = document.getElementById('list-' + status);
    const count = document.getElementById('count-' + status);
    list.innerHTML = '';

    const matching = tasks.filter(function (task) {
      const matchesStatus = task.status === status;
      const matchesSearch = task.title.toLowerCase().includes(query);
      const matchesPriority = priority === 'all' || task.priority === priority;
      return matchesStatus && matchesSearch && matchesPriority;
    });

    matching.forEach(function (task) {
      const key = task.id + ':' + task.status;
      const card = createCard(task);
      if (!renderedKeys.has(key)) {
        card.classList.add('card-enter'); // new or moved card: animate in
      }
      currentKeys.add(key);
      list.appendChild(card);
    });

    const label = '(' + matching.length + ')';
    if (count.textContent !== label) {
      count.textContent = label;
      if (hasRendered) {
        count.classList.remove('bump');
        void count.offsetWidth; // restart the animation
        count.classList.add('bump');
      }
    }
  });

  renderedKeys = currentKeys;
  hasRendered = true;
  updateProgress();
  updateDashboard();
}

// Percentage of all tasks that are in Done (ignores search and filter)
function updateProgress() {
  const total = tasks.length;
  const done = tasks.filter(function (task) { return task.status === 'done'; }).length;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);

  progressFill.style.width = percent + '%';
  progressBar.setAttribute('aria-valuenow', String(percent));
  progressText.textContent = percent + '% done · ' + done + ' of ' + total + (total === 1 ? ' task' : ' tasks');
}

// ---------- Dashboard: stats, ring, weekly chart, badges ----------

const weekColumns = [];

function buildWeekChart() {
  for (let i = 0; i < 7; i++) {
    const column = document.createElement('div');
    column.className = 'bar-col';

    const count = document.createElement('span');
    count.className = 'bar-count';

    const track = document.createElement('div');
    track.className = 'bar-track';

    const bar = document.createElement('div');
    bar.className = 'bar';
    track.appendChild(bar);

    const label = document.createElement('span');
    label.className = 'bar-label';

    column.append(count, track, label);
    weekBars.appendChild(column);
    weekColumns.push({ column: column, count: count, bar: bar, label: label });
  }
}

const badgeItems = {};

function buildBadges() {
  BADGES.forEach(function (badge) {
    const item = document.createElement('li');
    item.className = 'badge locked';
    item.title = badge.desc;

    const icon = document.createElement('span');
    icon.className = 'badge-icon';
    icon.textContent = badge.icon;
    icon.setAttribute('aria-hidden', 'true');

    const text = document.createElement('span');
    text.className = 'badge-text';
    text.textContent = badge.name;

    const state = document.createElement('span');
    state.className = 'sr-only';

    item.append(icon, text, state);
    badgeList.appendChild(item);
    badgeItems[badge.id] = { item: item, state: state, desc: badge.desc };
  });
}

function updateDashboard() {
  const stats = computeStats();

  statTotal.textContent = stats.total;
  statDone.textContent = stats.done;
  statPending.textContent = stats.pending;
  streakCount.textContent = stats.streak;

  // Completion ring
  const percent = stats.total === 0 ? 0 : Math.round((stats.done / stats.total) * 100);
  ringFill.setAttribute('stroke-dasharray', ((percent / 100) * RING_LENGTH).toFixed(1) + ' ' + RING_LENGTH);
  ringPercent.textContent = percent + '%';
  legendDone.textContent = stats.done;
  legendPending.textContent = stats.pending;

  // Weekly chart: last 7 days, today on the right
  const counts = [];
  for (let i = 6; i >= 0; i--) counts.push(activity[dateToISO(daysAgo(i))] || 0);
  const most = Math.max(1, Math.max.apply(null, counts));
  let weekSum = 0;

  counts.forEach(function (value, index) {
    const part = weekColumns[index];
    const date = daysAgo(6 - index);
    weekSum += value;

    part.count.textContent = value > 0 ? String(value) : '';
    part.bar.style.height = Math.max(value === 0 ? 0 : 12, (value / most) * 100) + '%';
    part.label.textContent = index === 6 ? 'Today' : date.toLocaleDateString('en-GB', { weekday: 'short' });
    part.column.classList.toggle('today', index === 6);
    part.column.classList.toggle('empty', value === 0);
  });

  weekTotal.textContent = weekSum === 0
    ? 'Finish a task to start your chart.'
    : weekSum + (weekSum === 1 ? ' task' : ' tasks') + ' completed in the last 7 days.';

  // Achievement badges
  BADGES.forEach(function (badge) {
    const parts = badgeItems[badge.id];
    const unlocked = unlockedBadges.includes(badge.id);
    parts.item.classList.toggle('locked', !unlocked);
    parts.item.classList.toggle('unlocked', unlocked);
    parts.state.textContent = unlocked ? ' (unlocked)' : ' (locked: ' + parts.desc + ')';
  });

  // Friendly empty state when there are no tasks at all
  emptyState.hidden = tasks.length !== 0;
}

// ---------- Add a task ----------

form.addEventListener('submit', function (event) {
  event.preventDefault();
  const title = input.value.trim();

  if (title === '') {
    input.focus();
    return; // ignore empty titles
  }

  const newTask = {
    id: Date.now(),
    title: title,
    priority: prioritySelect.value,
    status: 'todo'
  };
  if (dueInput.value) newTask.due = dueInput.value;
  tasks.push(newTask);

  input.value = '';
  dueInput.value = '';
  updateDueDisplay(); // back to the dd-mm-yyyy placeholder
  saveTasks();
  render();
});

// ---------- Move and delete (event delegation) ----------

board.addEventListener('click', function (event) {
  const button = event.target.closest('button[data-action]');
  if (!button) return;

  const card = button.closest('.task-card');
  const id = Number(card.dataset.id);
  const task = tasks.find(function (t) { return t.id === id; });
  if (!task) return;
  const action = button.dataset.action;

  if (action === 'delete') {
    if (card.classList.contains('card-leaving')) return;
    if (confirm('Delete "' + task.title + '"?')) {
      card.classList.add('card-leaving'); // play the exit animation first
      setTimeout(function () {
        tasks = tasks.filter(function (t) { return t.id !== id; });
        saveTasks();
        render();
      }, 250);
    }
    return;
  }

  const index = STATUSES.indexOf(task.status);
  const newIndex = action === 'right' ? index + 1 : index - 1;
  if (newIndex >= 0 && newIndex < STATUSES.length) {
    const rect = button.getBoundingClientRect();
    moveTask(task, STATUSES[newIndex], rect.left + rect.width / 2, rect.top);
  }
});

// Double-click a title to edit it
board.addEventListener('dblclick', function (event) {
  const title = event.target.closest('.task-title');
  if (!title) return;

  const id = Number(title.closest('.task-card').dataset.id);
  const task = tasks.find(function (t) { return t.id === id; });
  if (!task) return;
  const newTitle = prompt('Edit task title:', task.title);

  if (newTitle !== null && newTitle.trim() !== '') {
    task.title = newTitle.trim();
    saveTasks();
    render();
    



Claude is AI and can make mistakes.
Script
 · JS
// TaskFlow
// The tasks array is the single source of truth.
// We never edit cards directly: change the array, save it, then call render().
 
const STATUSES = ['todo', 'doing', 'done'];
const STATUS_LABELS = { todo: 'To Do', doing: 'In Progress', done: 'Done' };
 
const STORAGE_KEY = 'taskflow-tasks';
const ACTIVITY_KEY = 'taskflow-activity'; // { 'YYYY-MM-DD': tasks completed that day }
const BADGES_KEY = 'taskflow-badges';
const SEEN_KEY = 'taskflow-seen';
const IMPORT_URL = 'https://jsonplaceholder.typicode.com/todos?_limit=5';
const RING_LENGTH = 263.9; // circumference of the progress ring (2 * PI * 42)
 
const QUOTES = [
  'Small progress every day leads to big results.',
  'Start small, finish strong.',
  'One task at a time is still progress.',
  'Done is better than perfect.',
  'Clear the next step, then take it.',
  'Momentum beats motivation.',
  "Today's effort makes tomorrow easier.",
  'Progress is built one card at a time.'
];
 
const BADGES = [
  { id: 'first', icon: '🌱', name: 'First step', desc: 'Complete your first task',
    test: function (s) { return s.totalDone >= 1; } },
  { id: 'five', icon: '⭐', name: 'High five', desc: 'Complete 5 tasks',
    test: function (s) { return s.totalDone >= 5; } },
  { id: 'ten', icon: '🏆', name: 'Ten strong', desc: 'Complete 10 tasks',
    test: function (s) { return s.totalDone >= 10; } },
  { id: 'streak', icon: '🔥', name: 'On a roll', desc: 'Reach a 3-day streak',
    test: function (s) { return s.streak >= 3; } },
  { id: 'clear', icon: '🎯', name: 'Board cleared', desc: 'Finish every task on your board',
    test: function (s) { return s.total > 0 && s.done === s.total; } }
];
 
// ---------- Page elements ----------
 
const form = document.getElementById('task-form');
const input = document.getElementById('task-input');
const prioritySelect = document.getElementById('priority-select');
const dueInput = document.getElementById('due-input');
const dueDisplay = document.getElementById('due-display');
const board = document.getElementById('board');
const searchInput = document.getElementById('search-input');
const filterPriority = document.getElementById('filter-priority');
const importBtn = document.getElementById('import-btn');
const clearBtn = document.getElementById('clear-btn');
const message = document.getElementById('message');
const progressBar = document.getElementById('progress-bar');
const progressFill = document.getElementById('progress-fill');
const progressText = document.getElementById('progress-text');
const announcer = document.getElementById('announcer');
 
const statTotal = document.getElementById('stat-total');
const statDone = document.getElementById('stat-done');
const statPending = document.getElementById('stat-pending');
const streakCount = document.getElementById('streak-count');
const quoteText = document.getElementById('quote-text');
const ringFill = document.getElementById('ring-fill');
const ringPercent = document.getElementById('ring-percent');
const legendDone = document.getElementById('legend-done');
const legendPending = document.getElementById('legend-pending');
const weekBars = document.getElementById('week-bars');
const weekTotal = document.getElementById('week-total');
const badgeList = document.getElementById('badge-list');
const emptyState = document.getElementById('empty-state');
const emptyAdd = document.getElementById('empty-add');
const emptyImport = document.getElementById('empty-import');
const quickstart = document.getElementById('quickstart');
 
// ---------- Saving and loading ----------
 
function readJSON(key, fallback) {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch (error) {
    return fallback; // missing, blocked or corrupted: start fresh
  }
}
 
function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    // Storage can be full or blocked; the app keeps working without saving
  }
}
 
function saveTasks() {
  writeJSON(STORAGE_KEY, tasks);
}
 
function loadTasks() {
  const parsed = readJSON(STORAGE_KEY, []);
  if (!Array.isArray(parsed)) return [];
  // Keep only well-formed tasks so bad data can never crash render()
  return parsed.filter(function (task) {
    return task && typeof task.title === 'string' && STATUSES.includes(task.status);
  });
}
 
let tasks = loadTasks();
 
let activity = readJSON(ACTIVITY_KEY, {});
if (!activity || typeof activity !== 'object' || Array.isArray(activity)) activity = {};
 
let unlockedBadges = readJSON(BADGES_KEY, []);
if (!Array.isArray(unlockedBadges)) unlockedBadges = [];
 
// ---------- Helpers ----------
 
function capitalise(word) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}
 
function showMessage(text, type) {
  message.textContent = text;
  message.className = 'message' + (type ? ' message-' + type : '');
  message.hidden = text === '';
}
 
// Tell screen reader users what just happened
function announce(text) {
  announcer.textContent = '';
  announcer.textContent = text;
}
 
// Dates are stored as YYYY-MM-DD (the value of <input type="date">)
function isIsoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}
 
function dateToISO(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return date.getFullYear() + '-' + month + '-' + day;
}
 
function todayISO() {
  return dateToISO(new Date());
}
 
function daysAgo(n) {
  const date = new Date();
  date.setDate(date.getDate() - n);
  return date;
}
 
function formatDue(due) {
  if (!isIsoDate(due)) return String(due); // older tasks may hold plain text
  const date = new Date(due + 'T00:00:00');
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
 
function isOverdue(task) {
  return isIsoDate(task.due) && task.status !== 'done' && task.due < todayISO();
}
 
// ---------- Due date field: shows dd-mm-yyyy ----------
// The real <input type="date"> sits invisibly on top of a text label.
// The label shows "dd-mm-yyyy" until a date is picked, then the picked date.
 
function updateDueDisplay() {
  let text = 'dd-mm-yyyy';
  let empty = true;
  if (isIsoDate(dueInput.value)) {
    const parts = dueInput.value.split('-'); // yyyy-mm-dd
    text = parts[2] + '-' + parts[1] + '-' + parts[0];
    empty = false;
  }
  if (dueDisplay.textContent !== text) dueDisplay.textContent = text;
  dueDisplay.classList.toggle('is-empty', empty);
}
 
// Phones fire different events depending on the browser, so listen to all of them
['input', 'change', 'blur', 'focus', 'click', 'keyup'].forEach(function (name) {
  dueInput.addEventListener(name, updateDueDisplay);
});
 
// Safety net: some mobile browsers set the value without firing any event
setInterval(updateDueDisplay, 250);
 
// Desktop browsers only open the picker from the tiny icon, so open it on click.
// Touch devices already open it natively, so skip them (avoids a double picker).
dueInput.addEventListener('click', function () {
  if (window.matchMedia('(pointer: fine)').matches) {
    try { dueInput.showPicker(); } catch (error) {}
  }
});
 
// ---------- Activity, streak and badges ----------
 
function recordActivity(dateKey, change) {
  activity[dateKey] = (activity[dateKey] || 0) + change;
  if (activity[dateKey] <= 0) delete activity[dateKey];
  writeJSON(ACTIVITY_KEY, activity);
}
 
// Days in a row with at least one completed task.
// The streak stays alive if you completed something yesterday but not yet today.
function computeStreak() {
  let offset = activity[dateToISO(daysAgo(0))] > 0 ? 0 : 1;
  let count = 0;
  while (activity[dateToISO(daysAgo(offset))] > 0) {
    count++;
    offset++;
  }
  return count;
}
 
function computeStats() {
  const total = tasks.length;
  const done = tasks.filter(function (task) { return task.status === 'done'; }).length;
  const totalDone = Object.keys(activity).reduce(function (sum, key) {
    return sum + activity[key];
  }, 0);
  return { total: total, done: done, pending: total - done, totalDone: totalDone, streak: computeStreak() };
}
 
function checkBadges(silent) {
  const stats = computeStats();
  const unlocked = [];
 
  BADGES.forEach(function (badge) {
    if (!unlockedBadges.includes(badge.id) && badge.test(stats)) {
      unlockedBadges.push(badge.id);
      unlocked.push(badge);
    }
  });
 
  if (unlocked.length > 0) {
    writeJSON(BADGES_KEY, unlockedBadges);
    if (!silent) {
      const names = unlocked.map(function (badge) { return badge.icon + ' ' + badge.name; }).join(', ');
      showMessage('Achievement unlocked: ' + names, 'success');
      announce('Achievement unlocked: ' + unlocked.map(function (b) { return b.name; }).join(', '));
    }
  }
}
 
// Move a task to another column (used by the buttons and by drag and drop)
function moveTask(task, newStatus, x, y) {
  const oldStatus = task.status;
  if (oldStatus === newStatus) return;
 
  task.status = newStatus;
 
  if (newStatus === 'done') {
    task.completedAt = todayISO();
    recordActivity(task.completedAt, 1);
  } else if (oldStatus === 'done' && task.completedAt) {
    recordActivity(task.completedAt, -1);
    delete task.completedAt;
  }
 
  checkBadges(false);
  saveTasks();
  render();
  announce('Moved "' + task.title + '" to ' + STATUS_LABELS[newStatus]);
 
  if (newStatus === 'done') celebrate(x, y);
}
 
// ---------- Confetti ----------
 
function celebrate(x, y) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
 
  const colors = ['#4f78f5', '#8b5cf6', '#2fbf71', '#f5a524', '#ef5da8', '#14b8a6'];
 
  for (let i = 0; i < 36; i++) {
    const piece = document.createElement('span');
    const angle = Math.random() * Math.PI * 2;
    const distance = 60 + Math.random() * 110;
 
    piece.className = 'confetti';
    piece.style.left = x + 'px';
    piece.style.top = y + 'px';
    piece.style.background = colors[i % colors.length];
    piece.style.animationDuration = (0.9 + Math.random() * 0.7) + 's';
    piece.style.setProperty('--dx', Math.cos(angle) * distance + 'px');
    piece.style.setProperty('--dy', Math.sin(angle) * distance - 60 + 'px');
    piece.style.setProperty('--rot', Math.round(Math.random() * 720 - 360) + 'deg');
 
    piece.addEventListener('animationend', function () { piece.remove(); });
    document.body.appendChild(piece);
  }
}
 
// ---------- Cards ----------
 
// Build one card element for a task
function createCard(task) {
  const index = STATUSES.indexOf(task.status);
 
  const card = document.createElement('article');
  card.className = 'task-card';
  card.dataset.id = task.id;
  card.setAttribute('draggable', 'true');
  if (isOverdue(task)) card.classList.add('overdue');
 
  const title = document.createElement('h3');
  title.className = 'task-title';
  title.textContent = task.title;
  title.title = 'Double-click to edit';
 
  const meta = document.createElement('div');
  meta.className = 'task-meta';
 
  const priority = document.createElement('span');
  priority.className = 'priority priority-' + task.priority;
  priority.textContent = capitalise(task.priority || 'medium');
  meta.appendChild(priority);
 
  if (task.due) {
    const due = document.createElement('span');
    due.className = 'due-date';
    due.textContent = (isOverdue(task) ? 'Overdue · ' : 'Due ') + formatDue(task.due);
    meta.appendChild(due);
  }
 
  const actions = document.createElement('div');
  actions.className = 'task-actions';
 
  const left = document.createElement('button');
  left.className = 'action-btn';
  left.dataset.action = 'left';
  left.setAttribute('aria-label', 'Move left');
  left.textContent = '←';
  left.disabled = index === 0;
 
  const right = document.createElement('button');
  right.className = 'action-btn';
  right.dataset.action = 'right';
  right.setAttribute('aria-label', 'Move right');
  right.textContent = '→';
  right.disabled = index === STATUSES.length - 1;
 
  const del = document.createElement('button');
  del.className = 'action-btn action-delete';
  del.dataset.action = 'delete';
  del.setAttribute('aria-label', 'Delete task');
  del.textContent = '✕';
 
  actions.append(left, right, del);
  card.append(title, meta, actions);
  return card;
}
 
// ---------- Rendering ----------
 
// Remember which cards are already on screen so only NEW cards animate in
let renderedKeys = new Set();
let hasRendered = false;
 
// Rebuild the whole board from the tasks array.
// Search and priority filter only change what is shown, never the saved data.
function render() {
  const query = searchInput.value.trim().toLowerCase();
  const priority = filterPriority.value;
  const currentKeys = new Set();
 
  STATUSES.forEach(function (status) {
    const list = document.getElementById('list-' + status);
    const count = document.getElementById('count-' + status);
    list.innerHTML = '';
 
    const matching = tasks.filter(function (task) {
      const matchesStatus = task.status === status;
      const matchesSearch = task.title.toLowerCase().includes(query);
      const matchesPriority = priority === 'all' || task.priority === priority;
      return matchesStatus && matchesSearch && matchesPriority;
    });
 
    matching.forEach(function (task) {
      const key = task.id + ':' + task.status;
      const card = createCard(task);
      if (!renderedKeys.has(key)) {
        card.classList.add('card-enter'); // new or moved card: animate in
      }
      currentKeys.add(key);
      list.appendChild(card);
    });
 
    const label = '(' + matching.length + ')';
    if (count.textContent !== label) {
      count.textContent = label;
      if (hasRendered) {
        count.classList.remove('bump');
        void count.offsetWidth; // restart the animation
        count.classList.add('bump');
      }
    }
  });
 
  renderedKeys = currentKeys;
  hasRendered = true;
  updateProgress();
  updateDashboard();
}
 
// Percentage of all tasks that are in Done (ignores search and filter)
function updateProgress() {
  const total = tasks.length;
  const done = tasks.filter(function (task) { return task.status === 'done'; }).length;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
 
  progressFill.style.width = percent + '%';
  progressBar.setAttribute('aria-valuenow', String(percent));
  progressText.textContent = percent + '% done · ' + done + ' of ' + total + (total === 1 ? ' task' : ' tasks');
}
 
// ---------- Dashboard: stats, ring, weekly chart, badges ----------
 
const weekColumns = [];
 
function buildWeekChart() {
  for (let i = 0; i < 7; i++) {
    const column = document.createElement('div');
    column.className = 'bar-col';
 
    const count = document.createElement('span');
    count.className = 'bar-count';
 
    const track = document.createElement('div');
    track.className = 'bar-track';
 
    const bar = document.createElement('div');
    bar.className = 'bar';
    track.appendChild(bar);
 
    const label = document.createElement('span');
    label.className = 'bar-label';
 
    column.append(count, track, label);
    weekBars.appendChild(column);
    weekColumns.push({ column: column, count: count, bar: bar, label: label });
  }
}
 
const badgeItems = {};
 
function buildBadges() {
  BADGES.forEach(function (badge) {
    const item = document.createElement('li');
    item.className = 'badge locked';
    item.title = badge.desc;
 
    const icon = document.createElement('span');
    icon.className = 'badge-icon';
    icon.textContent = badge.icon;
    icon.setAttribute('aria-hidden', 'true');
 
    const text = document.createElement('span');
    text.className = 'badge-text';
    text.textContent = badge.name;
 
    const state = document.createElement('span');
    state.className = 'sr-only';
 
    item.append(icon, text, state);
    badgeList.appendChild(item);
    badgeItems[badge.id] = { item: item, state: state, desc: badge.desc };
  });
}
 
function updateDashboard() {
  const stats = computeStats();
 
  statTotal.textContent = stats.total;
  statDone.textContent = stats.done;
  statPending.textContent = stats.pending;
  streakCount.textContent = stats.streak;
 
  // Completion ring
  const percent = stats.total === 0 ? 0 : Math.round((stats.done / stats.total) * 100);
  ringFill.setAttribute('stroke-dasharray', ((percent / 100) * RING_LENGTH).toFixed(1) + ' ' + RING_LENGTH);
  ringPercent.textContent = percent + '%';
  legendDone.textContent = stats.done;
  legendPending.textContent = stats.pending;
 
  // Weekly chart: last 7 days, today on the right
  const counts = [];
  for (let i = 6; i >= 0; i--) counts.push(activity[dateToISO(daysAgo(i))] || 0);
  const most = Math.max(1, Math.max.apply(null, counts));
  let weekSum = 0;
 
  counts.forEach(function (value, index) {
    const part = weekColumns[index];
    const date = daysAgo(6 - index);
    weekSum += value;
 
    part.count.textContent = value > 0 ? String(value) : '';
    part.bar.style.height = Math.max(value === 0 ? 0 : 12, (value / most) * 100) + '%';
    part.label.textContent = index === 6 ? 'Today' : date.toLocaleDateString('en-GB', { weekday: 'short' });
    part.column.classList.toggle('today', index === 6);
    part.column.classList.toggle('empty', value === 0);
  });
 
  weekTotal.textContent = weekSum === 0
    ? 'Finish a task to start your chart.'
    : weekSum + (weekSum === 1 ? ' task' : ' tasks') + ' completed in the last 7 days.';
 
  // Achievement badges
  BADGES.forEach(function (badge) {
    const parts = badgeItems[badge.id];
    const unlocked = unlockedBadges.includes(badge.id);
    parts.item.classList.toggle('locked', !unlocked);
    parts.item.classList.toggle('unlocked', unlocked);
    parts.state.textContent = unlocked ? ' (unlocked)' : ' (locked: ' + parts.desc + ')';
  });
 
  // Friendly empty state when there are no tasks at all
  emptyState.hidden = tasks.length !== 0;
}
 
// ---------- Add a task ----------
 
form.addEventListener('submit', function (event) {
  event.preventDefault();
  const title = input.value.trim();
 
  if (title === '') {
    input.focus();
    return; // ignore empty titles
  }
 
  const newTask = {
    id: Date.now(),
    title: title,
    priority: prioritySelect.value,
    status: 'todo'
  };
  if (dueInput.value) newTask.due = dueInput.value;
  tasks.push(newTask);
 
  input.value = '';
  dueInput.value = '';
  updateDueDisplay(); // back to the dd-mm-yyyy placeholder
  saveTasks();
  render();
});
 
// ---------- Move and delete (event delegation) ----------
 
board.addEventListener('click', function (event) {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
 
  const card = button.closest('.task-card');
  const id = Number(card.dataset.id);
  const task = tasks.find(function (t) { return t.id === id; });
  if (!task) return;
  const action = button.dataset.action;
 
  if (action === 'delete') {
    if (card.classList.contains('card-leaving')) return;
    if (confirm('Delete "' + task.title + '"?')) {
      card.classList.add('card-leaving'); // play the exit animation first
      setTimeout(function () {
        tasks = tasks.filter(function (t) { return t.id !== id; });
        saveTasks();
        render();
      }, 250);
    }
    return;
  }
 
  const index = STATUSES.indexOf(task.status);
  const newIndex = action === 'right' ? index + 1 : index - 1;
  if (newIndex >= 0 && newIndex < STATUSES.length) {
    const rect = button.getBoundingClientRect();
    moveTask(task, STATUSES[newIndex], rect.left + rect.width / 2, rect.top);
  }
});
 
// Double-click a title to edit it
board.addEventListener('dblclick', function (event) {
  const title = event.target.closest('.task-title');
  if (!title) return;
 
  const id = Number(title.closest('.task-card').dataset.id);
  const task = tasks.find(function (t) { return t.id === id; });
  if (!task) return;
  const newTitle = prompt('Edit task title:', task.title);
 
  if (newTitle !== null && newTitle.trim() !== '') {
    task.title = newTitle.trim();
    saveTasks();
    render();
  }
});
 
// ---------- Drag and drop (mouse) ----------
// The ← and → buttons stay as the keyboard and touch alternative.
 
board.addEventListener('dragstart', function (event) {
  const card = event.target.closest('.task-card');
  if (!card) return;
  event.dataTransfer.setData('text/plain', card.dataset.id);
  event.dataTransfer.effectAllowed = 'move';
  card.classList.add('dragging');
});
 
board.addEventListener('dragend', function () {
  document.querySelectorAll('.dragging, .drag-over').forEach(function (element) {
    element.classList.remove('dragging', 'drag-over');
  });
});
 
document.querySelectorAll('.column').forEach(function (column) {
  column.addEventListener('dragover', function (event) {
    event.preventDefault(); // without this, drop never fires
    event.dataTransfer.dropEffect = 'move';
    column.classList.add('drag-over');
  });
 
  column.addEventListener('dragleave', function (event) {
    // Ignore dragleave events fired when moving over the column's children
    if (!column.contains(event.relatedTarget)) {
      column.classList.remove('drag-over');
    }
  });
 
  column.addEventListener('drop', function (event) {
    event.preventDefault();
    column.classList.remove('drag-over');
 
    const id = Number(event.dataTransfer.getData('text/plain'));
    const task = tasks.find(function (t) { return t.id === id; });
 
    if (task) moveTask(task, column.dataset.status, event.clientX, event.clientY);
  });
});
 
// ---------- Search and filter ----------
 
searchInput.addEventListener('input', render);
filterPriority.addEventListener('change', render);
 
// ---------- Import sample tasks from a public API ----------
 
async function importSampleTasks() {
  showMessage('', '');
  importBtn.disabled = true;
  importBtn.textContent = 'Importing...';
 
  try {
    const response = await fetch(IMPORT_URL);
    if (!response.ok) {
      throw new Error('Request failed with status ' + response.status);
    }
 
    const data = await response.json();
    if (!Array.isArray(data)) {
      throw new Error('Unexpected data from the API');
    }
 
    const priorities = ['low', 'medium', 'high'];
    const imported = data.map(function (item, i) {
      return {
        id: Date.now() + i,
        title: capitalise(String(item.title)),
        priority: priorities[i % priorities.length],
        status: item.completed ? 'done' : 'todo'
      };
    });
 
    tasks = tasks.concat(imported);
    saveTasks();
    render();
    showMessage('Imported ' + imported.length + ' sample tasks.', 'success');
  } catch (error) {
    showMessage('Sorry, we could not import the sample tasks. Check your internet connection and try again.', 'error');
  } finally {
    importBtn.disabled = false;
    importBtn.textContent = 'Import sample tasks';
  }
}
 
importBtn.addEventListener('click', importSampleTasks);
 
// ---------- Clear board ----------
 
clearBtn.addEventListener('click', function () {
  if (tasks.length === 0) {
    showMessage('The board is already empty.', '');
    return;
  }
  if (confirm('Delete all ' + tasks.length + ' tasks? This cannot be undone.')) {
    document.querySelectorAll('.task-card').forEach(function (card) {
      card.classList.add('card-leaving');
    });
    setTimeout(function () {
      tasks = [];
      saveTasks();
      render();
      showMessage('Board cleared.', '');
    }, 250);
  }
});
 
// ---------- Empty state buttons ----------
 
emptyAdd.addEventListener('click', function () {
  input.focus();
});
 
emptyImport.addEventListener('click', importSampleTasks);
 
// ---------- Dark / light mode (day / night switch) ----------
 
const themeToggle = document.getElementById('theme-toggle');
 
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeToggle.setAttribute('aria-checked', theme === 'dark' ? 'true' : 'false');
  themeToggle.setAttribute('aria-label', theme === 'dark' ? 'Dark mode on' : 'Dark mode off');
}
 
themeToggle.addEventListener('click', function () {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try {
    localStorage.setItem('theme', next);
  } catch (error) {} // storage may be blocked; the switch still works
});
 
applyTheme(document.documentElement.dataset.theme || 'light');
 
// ---------- Start ----------
 
// A different quote each day
quoteText.textContent = QUOTES[Math.floor(Date.now() / 86400000) % QUOTES.length];
 
buildWeekChart();
buildBadges();
checkBadges(true); // unlock any badges already earned, without a pop-up
updateDueDisplay();
render();
 
// Show the quick start guide open the first time someone visits
try {
  if (!localStorage.getItem(SEEN_KEY)) {
    quickstart.open = true;
    localStorage.setItem(SEEN_KEY, '1');
  }
} catch (error) {}
 
  
