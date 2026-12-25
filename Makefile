.PHONY: help build clean run test test-frontend test-backend test-coverage audit dist install-deps version

# Extract version from build.gradle.kts
VERSION := $(shell grep '^version = ' backend/build.gradle.kts | sed 's/version = "\(.*\)"/\1/')

# Tasks directory and extra server options for `make run`
TASKS ?= tasks
ARGS ?=

# Default target
help:
	@echo "Knutpunkt - Kanban Task Board"
	@echo ""
	@echo "Available targets:"
	@echo "  make build        - Build frontend and backend, create JAR"
	@echo "  make dist         - Build and copy JAR to ./build directory"
	@echo "  make run          - Run the application (TASKS=<dir>, ARGS=\"--port=9090\")"
	@echo "  make clean        - Clean all build artifacts"
	@echo "  make test         - Run all tests (frontend + backend)"
	@echo "  make test-frontend - Run frontend tests only"
	@echo "  make test-backend  - Run backend tests only"
	@echo "  make test-coverage - Run tests with coverage report"
	@echo "  make audit        - Scan frontend and backend dependencies"
	@echo "  make install-deps - Install frontend dependencies"
	@echo "  make version      - Show current version"
	@echo ""

# Build the project (frontend + backend JAR)
build:
	@echo "Building Knutpunkt v$(VERSION)..."
	@echo "Step 1: Building frontend..."
	cd frontend && npm run build
	@echo "Step 2: Building backend JAR..."
	cd backend && ./gradlew clean shadowJar --no-daemon

# Build and copy to project root build directory
dist: build
	@echo "Creating distribution (version $(VERSION))..."
	@mkdir -p build
	@cp backend/build/libs/knutpunkt-$(VERSION)-all.jar build/knutpunkt-$(VERSION).jar
	@echo "✓ JAR copied to: ./build/knutpunkt-$(VERSION).jar"
	@ls -lh build/

# Run the application
run:
	cd backend && ./gradlew run --no-daemon --args="'$(abspath $(TASKS))' $(ARGS)"

# Clean build artifacts
clean:
	@echo "Cleaning build artifacts..."
	@rm -rf build
	@rm -rf frontend/dist
	@rm -rf frontend/node_modules/.vite
	cd backend && ./gradlew clean --no-daemon
	@echo "✓ Cleaned"

# Run tests
test:
	@echo "========================================"
	@echo "Running Knutpunkt Test Suite"
	@echo "========================================"
	@echo ""
	@echo "Running frontend tests..."
	@cd frontend && npm test && echo "✓ Frontend tests passed" || (echo "✗ Frontend tests failed" && exit 1)
	@echo ""
	@echo "Running backend tests..."
	@cd backend && ./gradlew test --no-daemon && echo "✓ Backend tests passed" || (echo "✗ Backend tests failed" && exit 1)
	@echo ""
	@echo "========================================"
	@echo "✓ All tests passed!"
	@echo "========================================"

# Run frontend tests only
test-frontend:
	@echo "Running frontend tests..."
	cd frontend && npm test

# Run backend tests only
test-backend:
	@echo "Running backend tests..."
	cd backend && ./gradlew test --no-daemon

# Run tests with coverage
test-coverage:
	@echo "========================================"
	@echo "Running Tests with Coverage"
	@echo "========================================"
	@echo ""
	@echo "Running frontend tests with coverage..."
	@cd frontend && npm run test:coverage
	@echo ""
	@echo "Running backend tests with coverage..."
	@cd backend && ./gradlew test jacocoTestReport --no-daemon
	@echo ""
	@echo "========================================"
	@echo "Coverage reports generated:"
	@echo "  Frontend: frontend/coverage/index.html"
	@echo "  Backend:  backend/build/reports/jacoco/test/html/index.html"
	@echo "========================================"

# Audit both projects even if one scan fails
audit:
	@status=0; \
	echo "Auditing frontend dependencies..."; \
	(cd frontend && npm audit) || status=1; \
	echo "Auditing backend dependencies..."; \
	if ! command -v osv-scanner >/dev/null 2>&1; then \
		echo "OSV-Scanner v2 is required; see https://google.github.io/osv-scanner/installation/" >&2; \
		status=1; \
	elif (cd backend && ./gradlew cyclonedxDirectBom --no-daemon); then \
		osv-scanner scan source --lockfile backend/build/reports/cyclonedx-direct/bom.json || status=1; \
	else \
		status=1; \
	fi; \
	exit $$status

# Install frontend dependencies
install-deps:
	@echo "Installing frontend dependencies..."
	cd frontend && npm install
	@echo "✓ Dependencies installed"

# Show current version
version:
	@echo "$(VERSION)"
