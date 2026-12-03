# TaskFlow – Kanban Board

A browser-based Kanban board built with HTML, CSS and vanilla JavaScript. No frameworks, no build step.

**Live demo:** https://shalukhan0064-spec.github.io/taskflow-kanban/

![TaskFlow screenshot](screenshot.png)

## Features
- Add tasks with a title, priority and optional due date: type it as dd-mm-yyyy (it formats itself as you type), pick it from the calendar icon, or click a day in the Calendar view (empty titles and impossible dates are rejected)
- **Drag and drop** cards between To Do, In Progress and Done; the target column highlights while you drag over it
- ← and → buttons move tasks too, for keyboard and touch users
- Delete tasks with a confirmation prompt; double-click a title to edit it
- Tasks are saved in `localStorage`, so they survive a refresh
- "Import sample tasks" fetches 5 todos from the JSONPlaceholder API, with a loading state and a friendly error message
- Live search by title and a priority filter (these only change what is shown, not the saved data)
- Overdue cards get a warning colour and an "Overdue" label
- Progress bar showing the percentage of tasks in Done
- "Clear board" button with confirmation
- Welcome dashboard with task stats (total, completed, pending) and a daily motivation quote
- Completion ring, weekly productivity chart and a productivity streak (days in a row with a completed task)
- Achievement badges that unlock as you finish tasks, with a confetti celebration when a task is completed
- Friendly empty state with quick actions, and a quick start guide for first-time visitors
- **Left sidebar** with Home, My tasks, Calendar and Reports views, priority shortcuts (High / Medium / Low with open-task counts) and a Help button; it becomes a slide-out menu on phones and tablets
- **Calendar view**: a month grid that shows each task on its due date
- Dark / light mode switch that remembers your choice
- Animated background, logo and card effects (turned off automatically if your device prefers reduced motion)

## Accessibility and responsive design
- Every action works with the keyboard alone (Tab to a card's buttons, then Enter)
- Clear focus outlines, a "Skip to content" link, and screen reader announcements when a task moves
- Columns stack vertically on screens narrower than 700px, and the layout was checked at 375px wide
- Native drag and drop does not work on most phones, so the move buttons are always available

## How it works
- A `tasks` array in `script.js` is the single source of truth
- `saveTasks()` writes it to `localStorage` after every change; `loadTasks()` reads it back safely
- `render()` rebuilds the board from that array, applying the search and filter
- One click listener on the board handles all card buttons (event delegation)
- Drag and drop uses the HTML Drag and Drop API: `dragstart` stores the task id, `dragover` allows dropping, `drop` updates the task's status
- `importSampleTasks()` uses `fetch` with `async`/`await` and `try`/`catch`

## Run it locally
Download or clone the repo and open `index.html` in your browser. No install needed.

## Deploy
The site is hosted free on GitHub Pages: repo **Settings → Pages → Deploy from a branch → main / (root)**.

## Progress
- Week 1: static layout with HTML and CSS Grid
- Week 2: add, move and delete tasks with JavaScript
- Week 3: localStorage, API import and search
- Week 4: drag and drop, accessibility, responsive polish and deployment
