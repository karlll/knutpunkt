# Repository Guide

Knutpunkt is a local Kanban board. Tasks are persisted as Markdown files with YAML
frontmatter; the Kotlin/Ktor backend exposes them through a REST API and SSE, and the
React frontend, MCP server, and `kp` skill CLI are clients of that API.

## Project Areas

- `api/openapi.yaml` is the published HTTP API contract.
- `backend/` contains the Kotlin/Ktor server. Keep HTTP handling in routes and business
  and persistence behavior in services.
- `frontend/` contains the React/TypeScript application. API calls live in
  `src/lib/api.ts`; shared server state uses TanStack Query, while app-local state uses
  the Zustand stores.
- `mcp-server/` contains the TypeScript MCP adapter and its API client. MCP tools should
  call the Knutpunkt API rather than implement separate task persistence.
- `skills/knutpunkt/` contains the Claude Code skill and dependency-free `kp` CLI.
- `docs/`, `skills/`, and `api/` contain user and integration documentation; `.github/`
  contains CI and release workflows.

## Cross-Project Changes

- Keep task statuses (`planned`, `ongoing`, `done`), priorities (`low`, `medium`,
  `high`), and API behavior consistent across the OpenAPI spec, backend, frontend,
  MCP server, and skill CLI.
- When changing the API, update `api/openapi.yaml` and regenerate frontend types with
  `cd frontend && npm run generate-types`. The MCP server maintains its own API types
  in `mcp-server/src/api/client.ts`; keep those aligned when affected.
- Preserve the Markdown task-file format and status-directory behavior when changing
  backend persistence. Account for filesystem events as well as API-originated events
  when changing task updates.
- For task descriptions, follow `docs/TASK_WRITING_GUIDE.md` (also summarized in
  `skills/knutpunkt/references/task-writing.md`).

## Build and Verification

Run commands from the indicated directory:

| Area | Commands |
| --- | --- |
| Full application tests | `make test` |
| Frontend | `cd frontend && npm test && npm run lint && npm run build` |
| Backend | `cd backend && ./gradlew test --no-daemon` |
| MCP server | `cd mcp-server && npm run build` |
| Packaged application | `make build` |

Use the narrowest relevant tests first, then run broader checks when a change crosses
project boundaries. Frontend API types are generated from the OpenAPI spec; do not edit
`frontend/src/types/api.ts` by hand. Keep changes consistent with nearby code and its
existing tests. `make build` packages the frontend into the backend JAR, so build the
frontend first when validating the packaged application.
