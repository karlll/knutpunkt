# Backend Guide

The backend is a Kotlin/Ktor server with a Gradle wrapper and a Java 17 toolchain.
It exposes the REST API and SSE, and stores tasks as Markdown with YAML frontmatter.

## Structure

- `src/main/kotlin/com/ninjacontrol/knutpunkt/Application.kt`: CLI entry point,
  configuration, and server setup.
- `models/`: API and configuration models.
- `plugins/`: Ktor configuration, routing setup, file watching, and static content.
- `routes/`: HTTP, SSE, and WebSocket endpoints.
- `services/`: business logic, task persistence, events, and terminal sessions.
- `utils/`: Markdown parsing and filename utilities; `logging/`: logging filters.
- `src/main/resources/`: default application and logging configuration.
- `src/test/kotlin/`: application, route, service, and integration tests.

Keep HTTP handling in routes and business and persistence behavior in services.
Preserve the task-file format and status directories, and account for filesystem
events as well as API-originated events when changing task updates. For API changes,
update `../api/openapi.yaml` and affected clients as described in the root guide.

## Build, run, and test

Run these commands from `backend/`:

```bash
./gradlew build --no-daemon
./gradlew run --no-daemon --args="/path/to/tasks --host 127.0.0.1"
./gradlew test --no-daemon
```

The task directory argument is required. The server defaults to port 8080; use
`--port` to change it, or `./gradlew run --args="--help"` for CLI options.
The build can run independently, but JAR tasks include `../frontend/dist` if it
exists. Build the frontend first when a JAR with the current UI is needed.
Test reports are under `build/reports/tests/test/`, and coverage is under
`build/reports/jacoco/test/html/`.
