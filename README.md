# TaskFlow – Kanban Board

A browser-based Kanban board built with HTML, CSS and vanilla JavaScript.

## Features
- Add tasks with a title and priority (empty titles are rejected)
- Move tasks between To Do, In Progress and Done (← and → buttons)
- Delete tasks with a confirmation prompt
- Column counts update automatically
- Double-click a task title to edit it
- Responsive: columns stack below 700px

## How it works
- A `tasks` array in `script.js` is the single source of truth
- `render()` rebuilds the board from that array after every change
- One click listener on the board handles all card buttons (event delegation)

## Run it
Open `index.html` in your browser.

## Progress
- Week 1: static layout with HTML and CSS Grid
- Week 2: add, move and delete tasks with JavaScript

## Theme
- Dark / light mode toggle in the header (remembers your choice, defaults to your device setting)
