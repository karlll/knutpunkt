# Changelog

All notable changes to Knutpunkt will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.13.0] - 2026-12-25

### Changed
- **Breaking: the server only accepts connections from the same computer by default**
  - The default host is now `127.0.0.1` instead of `0.0.0.0`
  - Use `--host=0.0.0.0` to reach a board from other devices, such as a phone or from
    outside a container

### Added
- `LICENSE` file with the MIT license
- `make run` accepts `TASKS=<dir>` and `ARGS="<options>"`

### Fixed
- `make run` failing because no tasks directory was passed
- A new terminal session returning to the session list within 5 seconds
  - The server now sends a `session` message with the session ID when a terminal connects

## [0.12.0] - 2026-12-25

### Removed
- **Breaking: MCP server** (`mcp-server/`)
  - Use the `knutpunkt` agent skill and its `kp` CLI instead; see `skills/README.md` for
    Claude Code and GitHub Copilot setup
  - The last version that includes the MCP server is v0.11.0

### Changed
- The agent skill tells agents to claim tasks under their own name

## [0.11.0] - 2026-12-25

### Changed
- **Breaking: command-line options replace environment variables**
  - The tasks directory is now a required argument
  - `PORT`, `HOST`, `TASKS_DIRECTORY`, `ENABLE_CACHE`, `TERMINAL_*` and
    `SSE_KEEPALIVE_INTERVAL` are no longer read; use the matching options (see `--help`)
    or a config file passed with `--config`
  - Logging levels can still be set through environment variables
- **Redesigned Frontend**
  - New light and dark themes, branding and IBM Plex fonts
  - Redesigned header, board lanes, task cards and task editor
  - Settings, archive and terminal dialogs adapt to narrow screens

### Added
- **Task Filter**
  - Filter the tasks on the board without changing their order
- **Card Actions**
  - Action menu on each card, usable from the keyboard
- **Configurable Board Title**
  - Set with `--title` or in the config file, and editable in the Settings dialog
  - `PUT /api/v1/settings` updates the title; `title.default` exposes the configured one
- **Project Path**
  - `--project-path` records which project a board manages
- **Dirigent Workflow Pane**
  - Collapsible pane for browsing Dirigent workflow runs and following them live
- **Claude Code Agent Skill** (`skills/`)
  - `knutpunkt` skill wrapping the REST API through a dependency-free `kp` CLI
  - Automatic instance resolution: finds the board whose `--project-path` contains the
    current directory, so several projects can be worked on concurrently
  - Task references by board number (`kp get 12`) rather than UUID
  - `install.sh` to symlink the skill into `~/.claude/skills/`
- **Instance Registry**
  - Instances register themselves in `~/.knutpunkt/instances.json` at startup and
    deregister on shutdown, letting clients discover boards on any port
  - Registry location configurable via `$KNUTPUNKT_HOME`
  - Entries left by processes killed without a shutdown hook are pruned on the next write

### Fixed
- Tasks missing from an open board after a reconnect or rapid task creation
- Boards on a port other than 8080 sending their requests to port 8080
- Dependency vulnerabilities reported by `npm audit`

## [0.10.0] - 2026-01-24

### Added
- **Integrated Terminal Emulation**
  - Full terminal emulator with WebSocket backend integration
  - Session management: create, delete, rename terminal sessions
  - Session persistence and reconnection support
  - Output buffering and replay for reconnecting to sessions
  - Pin/unpin sessions to persistent tabs
  - Multi-session support with session picker UI
  - Inconsolata Nerd Font support for programming symbols and icons
  - Backend API endpoints for terminal sessions (`/api/v1/terminal/*`)
- **TabView Component**
  - Multi-view tab interface with support for both controlled and uncontrolled modes
  - Closable tabs with auto-switching to adjacent tab on close
  - Integration with pinned terminal sessions
- **Keyboard Shortcuts**
  - Press 'n' key to quickly create a new task
- **Server-Sent Events Improvements**
  - SSE keepalive heartbeat mechanism for connection stability
  - Configurable SSE heartbeat interval in backend settings
  - Configurable terminal buffer size in backend settings
- **Logging Enhancements**
  - Custom filter to suppress SSE heartbeat race condition errors

### Fixed
- Terminal UTF-8 character corruption and PTY lifecycle management
- Layout hierarchy for consistent vertical spacing
- Terminal UI/UX improvements (scrolling, loading, session picker)
- Delete button styling (outlined variant with red border)
- TaskChanges detection to only report actually changed fields in events
- Test warnings and stderr output in terminal tests
- Storybook configuration with missing providers and API mocks

## [0.9.0] - 2025-12-20

### Added
- Initial Kanban board with drag-and-drop task management
- File-based task storage with Markdown files and YAML frontmatter
- REST API with full CRUD operations for tasks
- Real-time updates via Server-Sent Events (SSE)
  - Task-level events (semantic operations)
  - File-level events (filesystem changes)
- React frontend with ShadCN UI components
- Task filtering by status, assignee, category, and priority
- Task ordering within columns
- Backend terminal support (optional)
- Settings API endpoint
- Version API endpoint at `/api/v1/version` with build metadata
- GitHub Actions CI/CD workflows for testing and releases
- Automated release preparation script (`scripts/release.sh`)
- Dynamic version extraction in Makefile and start.sh
- Comprehensive OpenAPI specification
- Full test coverage for frontend and backend

### Technical Details
- Backend: Kotlin + Ktor 3.0.3 with Netty
- Frontend: React 19 + Vite + TypeScript
- UI: ShadCN components with Tailwind CSS
- State management: TanStack Query + Zustand
- Build: Gradle with shadow JAR packaging
- JAR manifest includes build metadata (version, timestamp, git commit)
- Deployment: Single JAR with embedded static frontend

[Unreleased]: https://github.com/karlll/knutpunkt/compare/v0.13.0...HEAD
[0.13.0]: https://github.com/karlll/knutpunkt/compare/v0.12.0...v0.13.0
[0.12.0]: https://github.com/karlll/knutpunkt/compare/v0.11.0...v0.12.0
[0.11.0]: https://github.com/karlll/knutpunkt/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/karlll/knutpunkt/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/karlll/knutpunkt/releases/tag/v0.9.0
