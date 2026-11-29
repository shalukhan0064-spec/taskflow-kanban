// TaskFlow – Week 2
// The tasks array is the single source of truth.
// We never edit cards directly: change the array, then call render().

const STATUSES = ['todo', 'doing', 'done'];

let tasks = [
  { id: 1, title: 'Design login page',     priority: 'high',   status: 'todo',  due: 'Due 5 Dec' },
  { id: 2, title: 'Write project README',  priority: 'low',    status: 'todo',  due: 'Due 8 Dec' },
  { id: 3, title: 'Plan sprint backlog',   priority: 'medium', status: 'todo',  due: 'Due 6 Dec' },
  { id: 4, title: 'Build Kanban layout',   priority: 'high',   status: 'doing', due: 'Due 3 Dec' },
  { id: 5, title: 'Choose colour palette', priority: 'medium', status: 'doing', due: 'Due 4 Dec' },
  { id: 6, title: 'Set up Git repository', priority: 'low',    status: 'done',  due: 'Due 28 Nov' }
];

const form = document.getElementById('task-form');
const input = document.getElementById('task-input');
const prioritySelect = document.getElementById('priority-select');
const board = document.getElementById('board');

function capitalise(word) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

// Build one card element for a task
function createCard(task) {
  const index = STATUSES.indexOf(task.status);

  const card = document.createElement('article');
  card.className = 'task-card';
  card.dataset.id = task.id;

  const title = document.createElement('h3');
  title.className = 'task-title';
  title.textContent = task.title;
  title.title = 'Double-click to edit';

  const meta = document.createElement('div');
  meta.className = 'task-meta';

  const priority = document.createElement('span');
  priority.className = 'priority priority-' + task.priority;
  priority.textContent = capitalise(task.priority);
  meta.appendChild(priority);

  if (task.due) {
    const due = document.createElement('span');
    due.className = 'due-date';
    due.textContent = task.due;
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

// Rebuild the whole board from the tasks array
function render() {
  STATUSES.forEach(function (status) {
    const list = document.getElementById('list-' + status);
    const count = document.getElementById('count-' + status);
    list.innerHTML = '';

    const matching = tasks.filter(function (task) {
      return task.status === status;
    });

    matching.forEach(function (task) {
      list.appendChild(createCard(task));
    });

    count.textContent = '(' + matching.length + ')';
  });
}

// Add a task
form.addEventListener('submit', function (event) {
  event.preventDefault();
  const title = input.value.trim();

  if (title === '') {
    input.focus();
    return; // ignore empty titles
  }

  tasks.push({
    id: Date.now(),
    title: title,
    priority: prioritySelect.value,
    status: 'todo'
  });

  input.value = '';
  render();
});

// One click listener for the whole board (event delegation)
board.addEventListener('click', function (event) {
  const button = event.target.closest('button[data-action]');
  if (!button) return;

  const card = button.closest('.task-card');
  const id = Number(card.dataset.id);
  const task = tasks.find(function (t) { return t.id === id; });
  const action = button.dataset.action;

  if (action === 'delete') {
    if (confirm('Delete "' + task.title + '"?')) {
      tasks = tasks.filter(function (t) { return t.id !== id; });
    }
  } else {
    const index = STATUSES.indexOf(task.status);
    const newIndex = action === 'right' ? index + 1 : index - 1;
    if (newIndex >= 0 && newIndex < STATUSES.length) {
      task.status = STATUSES[newIndex];
    }
  }

  render();
});

// Stretch goal: double-click a title to edit it
board.addEventListener('dblclick', function (event) {
  const title = event.target.closest('.task-title');
  if (!title) return;

  const id = Number(title.closest('.task-card').dataset.id);
  const task = tasks.find(function (t) { return t.id === id; });
  const newTitle = prompt('Edit task title:', task.title);

  if (newTitle !== null && newTitle.trim() !== '') {
    task.title = newTitle.trim();
    render();
  }
});

// Dark / light mode
const themeToggle = document.getElementById('theme-toggle');
const toggleIcon = document.getElementById('toggle-icon');
const toggleLabel = document.getElementById('toggle-label');

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  // The button shows the mode you will switch TO
  if (theme === 'dark') {
    toggleIcon.textContent = '☀️';
    toggleLabel.textContent = 'Light';
    themeToggle.setAttribute('aria-label', 'Switch to light mode');
  } else {
    toggleIcon.textContent = '🌙';
    toggleLabel.textContent = 'Dark';
    themeToggle.setAttribute('aria-label', 'Switch to dark mode');
  }
}

themeToggle.addEventListener('click', function () {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try {
    localStorage.setItem('theme', next);
  } catch (e) {} // storage may be blocked; the toggle still works
});

applyTheme(document.documentElement.dataset.theme || 'light');

render();
