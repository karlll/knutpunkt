# Frontend Guide

The frontend is a React/TypeScript application built with Vite. It uses TanStack
Query for shared server state, Zustand for app-local state, and MSW for API mocks.

## Structure

- `src/main.tsx` and `src/App.tsx`: application entry point and composition.
- `src/components/`: application UI, including `kanban/`, `terminal/`, `workflow/`,
  and reusable `ui/` components.
- `src/contexts/` and `src/hooks/`: shared React context and hooks, including events.
- `src/lib/api.ts`: API client; `src/stores/`: Zustand stores.
- `src/mocks/`: MSW handlers and mock data; `src/test/`: test setup and utilities.
- `src/types/api.ts`: generated OpenAPI types; do not edit by hand.
- `src/stories/` and `.storybook/`: Storybook examples and configuration; component
  tests and stories also live alongside components.
- `public/`: static assets; `vite.config.ts`: Vite, proxy, and Vitest configuration.

When the API changes, update `../api/openapi.yaml`, run `npm run generate-types`,
and keep affected clients aligned as described in the root guide.

## Build, run, and test

Run these commands from `frontend/`:

```bash
npm ci                  # Install dependencies
npm run dev             # Vite with mock API; no backend needed
npm run dev:local       # Vite with the real backend
npm run build           # Type-check and build to dist/
npm run preview         # Preview the production build
npm test                # Type-check and run unit tests
npm run lint
```

For `dev:local`, start the backend separately; Vite proxies `/api` to
`http://127.0.0.1:8080`. `VITE_API_BASE_URL` can override the default `/api/v1`;
see `.env.local.example`. Use `npm run test:coverage` for coverage or
`npm run storybook` for component development.
