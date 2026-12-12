# DataPilot Architecture Documentation

## 1. System Overview

DataPilot is structured as an **npm workspaces monorepo** separating the React/Vite single-page application (`client/`) from the Node.js/Express REST API (`server/`).

```
datapilot/
├── client/                  # React + Vite + TypeScript + Tailwind + shadcn/ui
│   └── src/
│       ├── app/             # Router & QueryClient providers
│       ├── components/      # Reusable UI primitives, layout shell, feedback states
│       ├── features/        # Feature-scoped hooks & domain components
│       ├── lib/             # API client, Zod env parsing, className utilities
│       ├── pages/           # Route-level page compositions
│       └── types/           # Shared frontend API contracts
├── server/                  # Express + TypeScript + Mongoose + Zod
│   └── src/
│       ├── config/          # Validated env config & MongoDB lifecycle
│       ├── constants/       # HTTP status codes & canonical error codes
│       ├── controllers/     # Thin HTTP handlers delegating to services
│       ├── middleware/      # Auth (JWT cookie), Zod validation, 404, error handler
│       ├── models/          # Mongoose schemas & document methods
│       ├── routes/          # Versioned API route wiring (/api/v1)
│       ├── services/        # Business logic & data processing (Papa Parse, ExcelJS)
│       ├── utils/           # Response formatter, AppError, JWT helpers, asyncHandler
│       └── validators/      # Zod schemas for request validation
├── docs/                    # Architecture & engineering decision records
└── scripts/                 # Cross-platform dev runner & env verification scripts
```

---

## 2. Backend Layering & Request Lifecycle

Every request flows through a strict, single-responsibility pipeline:

1. **Security & Parsing Middleware** (`app.ts`): `helmet`, credentialed `cors`, JSON/URL-encoded body size limits (`1mb`), `cookie-parser`.
2. **Router** (`routes/`): Maps versioned paths (`/api/v1/...`) and applies `validateRequest({ body, query, params })` using Zod schemas before reaching controllers.
3. **Controller** (`controllers/`): Wrapped in `asyncHandler`; extracts validated inputs, invokes service functions, and formats output via `sendSuccess()`.
4. **Service** (`services/`): Pure business logic, database operations, and data-processing pipelines independent of Express `req`/`res`.
5. **Centralized Error Handling** (`middleware/errorHandler.ts`): Normalizes `AppError`, `ZodError`, Mongoose `ValidationError`/`CastError`, and malformed JSON into the standard envelope:
   ```json
   {
     "success": false,
     "error": {
       "code": "VALIDATION_ERROR",
       "message": "Request validation failed",
       "details": []
     },
     "timestamp": "2026-12-11T00:00:00.000Z"
   }
   ```

---

## 3. Architecture Decision Records (ADRs)

### ADR-001: npm Workspaces Without Extra Orchestrator
- **Decision**: Use native npm workspaces (`client`, `server`) and a lightweight Node.js script (`scripts/dev.mjs`).
- **Rationale**: Zero extra build-tool overhead for two packages while maintaining unified `npm run build`, `npm test`, `npm run lint`, and `npm run typecheck`.
- **Trade-off**: If more packages (e.g., shared types package, worker service) are added later, caching orchestrators like Turborepo can be introduced without changing the directory layout.

### ADR-002: Express `createApp()` Factory Separated From `server.ts`
- **Decision**: Export `createApp()` without side effects (no `app.listen()` or `mongoose.connect()` inside `app.ts`).
- **Rationale**: Allows Supertest integration tests to exercise real middleware, routing, Zod validation, and error formatting deterministically without binding TCP ports.
- **Trade-off**: Server bootstrap logic lives explicitly in `server.ts`.

### ADR-003: JWT Stored in `HttpOnly` Cookies
- **Decision**: Issue and verify authentication JWTs via `HttpOnly` cookies (`COOKIE_NAME`), with optional `Authorization: Bearer` fallback for programmatic testing.
- **Rationale**: Prevents client-side JavaScript (`XSS`) from reading session tokens, paired with `credentials: 'include'` on the frontend `apiRequest` client.
- **Trade-off**: Requires explicit CORS `credentials: true` and `SameSite` cookie policy alignment across environments.

### ADR-004: Honest Capability Reporting & In-Process Data Services
- **Decision**: Wrap `Papa Parse` and `ExcelJS` in dedicated server services (`services/dataProcessing/`) and report real module readiness via `/api/v1/health` (`capabilities`).
- **Rationale**: Establishes tested parsing and deterministic transformation primitives (`trim_whitespace`, `normalize_nulls`, `deduplicate_rows`, `snake_case_headers`) before building persistence and AI recommendation routes.
- **Trade-off**: In-process parsing is suitable for small-to-medium files during early development; large multi-megabyte datasets in production will require streaming parsers and a background worker queue (e.g., BullMQ + Redis) to avoid blocking the Node.js event loop.

### ADR-005: Strict Environment Validation Without Secret Fallbacks
- **Decision**: Validate all server environment variables with Zod (`server/src/config/env.ts`) and fail fast on startup if `MONGODB_URI` or `JWT_SECRET` (minimum 32 chars) is missing.
- **Rationale**: Prevents accidental deployment with weak or hardcoded credentials.
- **Trade-off**: Developers must copy `.env.example` to `server/.env` before starting the API server (`npm run check:env` helps verify this).

### ADR-006: Dark-First Tokenized Design System (`client/src/design-system/` & `client/src/components/ui/`)
- **Decision**: Define centralized color, typography, spacing, radius, elevation, and breakpoint tokens (`tokens.ts` + CSS variables in `index.css`) paired with accessible Radix-backed primitives (`Button`, `Input`, `Table`, `Card`, `Dialog`/`ConfirmDialog`, `Drawer`, `Tooltip`, `DropdownMenu`, `Skeleton`, `Toast`, `EmptyState`, `ErrorState`).
- **Rationale**: Ensures consistent dark navy/charcoal surfaces, keyboard accessibility, focus indicators, and responsive mobile/desktop navigation across all 9 DataPilot application views without duplicating styling or behavior.
- **Trade-off**: Requires maintaining token parity between `tokens.ts` and CSS custom properties in `index.css` when introducing new theme modes.

