# Knutpunkt

A local Kanban board for humans and AI agents working together.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/board-dark.png">
  <img src="docs/images/screenshots/board-light.png" alt="Knutpunkt board with tasks in the Planned, Ongoing and Done columns">
</picture>

## Overview

Tasks are stored as Markdown files with YAML frontmatter in `tasks/{planned,ongoing,done}/` directories. The backend provides a REST API and Server-Sent Events for real-time updates. The frontend is a React application with drag-and-drop Kanban board interface.

### Screenshots

**Edit tasks in Markdown**, with a preview, syntax highlighting and optional Vim keybindings.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/task-editor-dark.png">
  <img src="docs/images/screenshots/task-editor-light.png" alt="Task editor showing a Markdown description, status, priority, assignees and categories">
</picture>

**Move tasks** by dragging them, or from the menu on each card.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/drag-and-drop-dark.png">
  <img src="docs/images/screenshots/drag-and-drop-light.png" alt="A task card being dragged from Planned to Ongoing">
</picture>

**Use the terminal** without leaving the board. Here, `kp` lists the planned tasks and claims one.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/terminal-dark.png">
  <img src="docs/images/screenshots/terminal-light.png" alt="Built-in terminal listing and claiming tasks with the kp command">
</picture>

**Follow workflow runs** from [Dirigent](https://github.com/karlll/dirigent), next to the board.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/workflows-dark.png">
  <img src="docs/images/screenshots/workflows-light.png" alt="Workflow pane listing running and completed Dirigent workflow runs">
</picture>

### Agent interaction, examples

- **User:** _"List tasks"_
- **User:** _"Claim task #2, read and propose a solution"_
- (After discussion about a feature) **User:** _"Create a new task for implementing the proposed solution"_

### Task file example

Example task file. The frontmatter contains metadata used and updated by the application.

```markdown
---
id: "012c13e7-0129-431a-9d48-fe14912d495b"
number: 33
title: "Indicate VIM mode"
createdAt: "2025-12-13T15:48:07.746557Z"
updatedAt: "2025-12-20T21:09:01.369841Z"
assignees:
- "Claude Code"
categories:
- "frontend"
priority: "medium"
order: 6
---

# Indicator showing VIM mode

## Overview

The MarkdownEditor has support for VIM mode. If it is active, a small label below the MarkdownEditor should show this. Also, the current VIM editing mode of the MarkdownEditor should be printed (all modes available to the codemirror-vim plugin should be supported)

## Requirements

- When VIM mode is active, a text or label or other suitable UI element should indicate it just below the editor area.
- The current edit mode should also be indicated
- When VIM mode is not active, nothing should be displayed

## Acceptance Criteria

- [ ] Indicator and mode information is available for VIM mode
- [ ] When VIM mode is inactive, nothing is displayed
```

## Features

- Kanban board with three columns (planned, ongoing, done)
- Drag-and-drop task ordering and status changes, plus a keyboard-accessible menu on each card
- Built-in Markdown editor with preview and optional Vim keybindings
- Filter by title, number or category (press `/`)
- Real-time updates via Server-Sent Events
- File-based storage using Markdown with YAML frontmatter
- Light and dark themes that follow the system setting, and a layout that adapts to small screens
- Archive for older done tasks
- Built-in terminal with sessions you can rejoin or pin as tabs (off by default)
- Workflow pane for following [Dirigent](https://github.com/karlll/dirigent) runs; it expects Dirigent at `http://127.0.0.1:8081`
- Agent skill and `kp` CLI for AI coding agents such as Claude Code and GitHub Copilot

## Prerequisites

- Node.js 20.19+ or 22.12+ (to build the frontend; the `kp` CLI needs Node.js 20+)
- Java 17+
- Make (optional, for convenience commands)

## Quick Start

### Build

```bash
# Install frontend dependencies
cd frontend && npm install && cd ..

# Build both frontend and backend
make dist
```

This creates `build/knutpunkt-<version>.jar` containing the backend server and bundled frontend.

### Run

```bash
# Start the server with a tasks directory
./start.sh ./tasks

# With a custom port and title
./start.sh /path/to/tasks --port=9090 --title="My Project"

# With debug logging
APP_LOG_LEVEL=DEBUG ./start.sh ./tasks

# Enable terminal support
./start.sh ./tasks --terminal=true

# Use an external config file
./start.sh ./tasks --config=/path/to/application.conf
```

Access the application at http://127.0.0.1:8080

> [!WARNING]
> Knutpunkt has no login, so by default it only accepts connections from your own computer.
> With `--host=0.0.0.0`, anyone on your network can read and change the board. Avoid
> combining that with `--terminal=true`, which also gives them a shell on your computer.

### Running from JAR

Download the JAR from the [latest release](https://github.com/karlll/knutpunkt/releases/latest), or use the one you built, and run it with Java:

```bash
# Specify tasks directory (required)
java -jar build/knutpunkt-<version>.jar /path/to/tasks

# With options
java -jar build/knutpunkt-<version>.jar /path/to/tasks --port=9090 --title="My Project"
```

### CLI Options

The tasks directory is a required positional argument. All other settings are optional:

| Option | Description | Default |
|--------|-------------|---------|
| `--port`, `-p` | Server port | 8080 |
| `--host` | Address to listen on (`0.0.0.0` for all network interfaces) | 127.0.0.1 |
| `--title` | Application title | Knutpunkt |
| `--cache` | Enable task caching (true/false) | true |
| `--terminal` | Enable PTY terminal support (true/false) | false |
| `--terminal-timeout` | Terminal idle timeout in minutes | 30 |
| `--terminal-buffer` | Terminal output buffer size | 100 |
| `--sse-keepalive` | SSE heartbeat interval in seconds | 15 |
| `--project-path` | Path to the project directory this board serves | (none) |
| `--config`, `-c` | Path to external application.conf file | (none) |
| `-h`, `--help` | Show help and exit | |

### Instance Registry

On startup each instance records itself in `~/.knutpunkt/instances.json` (override the
directory with `$KNUTPUNKT_HOME`), and removes itself on shutdown:

```json
[
  {
    "port": 8091,
    "host": "127.0.0.1",
    "projectPath": "/Users/karl/Projects/foo",
    "tasksDirectory": "/Users/karl/Projects/foo/tasks",
    "title": "Foo",
    "pid": 41890,
    "startedAt": "2026-07-29T20:08:25.129Z"
  }
]
```

This lets local clients find the board serving a given project without scanning ports —
see `kp instances` in [skills/README.md](skills/README.md). It is a hint, not a source of
truth: clients confirm an instance by calling `GET /api/v1/settings` on it. Entries left
behind by a process that was killed outright are pruned the next time any instance writes
the file, so a stale registry is self-correcting and never needs manual cleanup.

### Environment Variables

- `KNUTPUNKT_HOME` - Directory for the instance registry (default: `~/.knutpunkt`)
- `APP_LOG_LEVEL` - Application log level: DEBUG, INFO, WARN, ERROR (default: DEBUG)
- `KTOR_LOG_LEVEL` - Ktor framework log level (default: INFO)
- `LOG_LEVEL` - Root log level (default: INFO)

### Configuration Precedence

Settings are resolved in this order (highest to lowest):
1. CLI arguments
2. External config file (`--config`)
3. Built-in `application.conf` defaults

## Development

### Frontend

```bash
cd frontend

# Development server with API mocks
npm run dev

# Development server with real backend (expects it on port 8080)
npm run dev:local

# Run tests
npm test

# Run tests with coverage
npm run test:coverage

# Type checking
npm run build  # includes tsc check

# Generate API types from OpenAPI spec
npm run generate-types

# Storybook
npm run storybook
```

The frontend runs on http://127.0.0.1:5173 (Vite default).

### Backend

```bash
cd backend

# Run development server (the path is relative to backend/)
./gradlew run --args="../tasks"

# Run tests
./gradlew test

# Run tests with coverage
./gradlew test jacocoTestReport

# Build JAR only
./gradlew shadowJar
```

The backend runs on http://127.0.0.1:8080.

### Full Project

```bash
# Build everything
make build

# Run the backend from source, on ./tasks or another folder
make run
make run TASKS=/path/to/tasks ARGS="--port=9090"

# Run all tests (frontend + backend)
make test

# Run with coverage reports
make test-coverage

# Scan frontend and backend dependencies for known vulnerabilities
make audit

# Clean all build artifacts
make clean

# Show version
make version
```

`make audit` runs `npm audit` for the frontend and OSV-Scanner for the backend,
including test dependencies. Install [OSV-Scanner v2](https://google.github.io/osv-scanner/installation/)
and make it available on `PATH`. Gradle generates a CycloneDX inventory of
resolved backend dependencies at `backend/build/reports/cyclonedx-direct/bom.json`
for OSV-Scanner to scan; no NVD API key is required. The target runs both scans
and exits nonzero if either fails or reports vulnerabilities. The scans require
network access and send dependency information to the configured npm registry
and OSV service.

### Project Structure

```
knutpunkt/
├── api/
│   └── openapi.yaml           # OpenAPI 3.0 API specification
├── frontend/                  # React/TypeScript frontend
│   ├── src/
│   │   ├── components/        # UI components (ShadCN + custom)
│   │   ├── hooks/            # React hooks
│   │   ├── lib/              # API client and utilities
│   │   └── types/            # TypeScript types
│   ├── public/               # Static assets
│   └── package.json
├── backend/                   # Kotlin/Ktor backend
│   └── src/main/kotlin/com/ninjacontrol/knutpunkt/
│       ├── Application.kt     # Entry point
│       ├── models/           # Data models
│       ├── services/         # Business logic
│       ├── routes/           # HTTP routes
│       ├── plugins/          # Ktor plugins
│       └── utils/            # Utilities
├── skills/                   # Agent skill and kp CLI
│   └── knutpunkt/
├── tasks/                    # Task storage (file-based)
│   ├── planned/
│   ├── ongoing/
│   └── done/
├── Makefile                  # Build automation
└── start.sh                  # Startup script
```

## API

REST API is documented in `api/openapi.yaml` (OpenAPI 3.0).

Base URL: `http://127.0.0.1:8080/api/v1`

### Endpoints

- `GET /tasks` - List tasks (with filtering)
- `GET /tasks/{id}` - Get task by ID
- `POST /tasks` - Create task
- `PUT /tasks/{id}` - Update task
- `DELETE /tasks/{id}` - Delete task
- `PATCH /tasks/{id}/status` - Update task status
- `PATCH /tasks/{id}/order` - Update task order/status
- `GET /events/tasks` - SSE stream of task events
- `GET /events/files` - SSE stream of file events
- `GET /settings` - Backend configuration
- `PUT /settings` - Update a setting (only `title` can be changed)
- `GET /version` - Version information

With `--terminal=true`:

- `GET /terminal/sessions` - List terminal sessions
- `PATCH /terminal/sessions/{id}` - Rename a session
- `DELETE /terminal/sessions/{id}` - End a session
- `WS /terminal/session` - Start or rejoin a session

## Agent Skills

`skills/` contains a skill that lets AI coding agents such as Claude Code and GitHub
Copilot list, create, claim and update tasks through the `kp` CLI. It costs almost no
context until the board is actually used, and finds the right board automatically when
several instances run for several projects.

To install it for Claude Code:

```sh
./skills/install.sh
ln -s ~/.claude/skills/knutpunkt/scripts/kp ~/.local/bin/kp   # optional, puts kp on PATH
```

In Claude Code, every `kp` call goes through the `Bash` tool, so allowlist it in
`~/.claude/settings.json` to avoid a permission prompt per call:

```json
{ "permissions": { "allow": ["Bash(kp:*)"] } }
```

**Setup**: See [skills/README.md](skills/README.md) for the full details, including
GitHub Copilot setup and scoping the allowlist per project.

## Documentation

- [skills/README.md](skills/README.md) - Agent skill setup for Claude Code and GitHub Copilot
- [docs/TASK_WRITING_GUIDE.md](docs/TASK_WRITING_GUIDE.md) - Guidelines for writing effective tasks
- [api/openapi.yaml](api/openapi.yaml) - Complete API specification

## License

[MIT](LICENSE)
