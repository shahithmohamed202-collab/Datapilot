# DataPilot — AI-Powered Data Quality & Workflow Automation Platform

DataPilot is a modular MERN + TypeScript application for ingesting datasets, diagnosing data quality issues, reviewing AI-assisted cleaning recommendations, executing reproducible transformation workflows, and exporting clean datasets.

## Current Implementation Status

**Implemented & Connected:**
- Monorepo setup using npm workspaces (`client/` + `server/`) with ESLint, Prettier, and strict TypeScript
- Modular Express + TypeScript backend (`routes`, `controllers`, `services`, `models`, `middleware`, `validators`, `storage`, `jobs`, `config`, `types`, `utils`)
- Correlation IDs (`X-Correlation-Id`), structured JSON logging, centralized error handling, API versioning (`/api/v1`), OpenAPI 3.0 spec (`/api/v1/openapi.json`), and Swagger UI (`/api/v1/docs`)
- Complete Authentication & User Management:
  - Registration, login, logout, `bcrypt` password hashing, JWT access + rotating `HttpOnly` refresh cookies with reuse revocation
  - Single-use expiring password reset tokens, email verification tokens, profile updates, password changes, account deletion (with owned dataset cleanup), and RBAC (`requireRole`)
  - Rate limiting, trusted CORS origins, CSRF origin/referer verification, strict Zod input validation
- Complete Dataset Management & Streaming Ingestion:
  - Multipart `.csv` & `.xlsx` uploads via Multer with real file-signature/UTF-8 validation (legacy binary `.xls` rejected safely)
  - Streaming CSV (Papa Parse) & Excel (ExcelJS) analysis enforcing file-size, row, and column limits
  - Header normalization, column type inference, null counts, bounded 25-row previews, and private disk storage (`LocalPrivateStorageAdapter`) preventing path traversal
  - Per-user ownership enforcement, search, filter, sort, pagination, rename, and delete with storage cleanup
- Dark-First Enterprise Design System & React Frontend:
  - Tokenized dark navy/charcoal theme (`Dark` default, `Light`, `System`), collapsible sidebar, mobile drawer, `Ctrl+K` global search, toast notifications, confirmation dialogs, skeletons, tables, and error/empty states
  - Connected Login, Registration, Forgot/Reset Password, Protected Routes, Profile & Security Settings, Drag-and-Drop Upload with live progress bar, Dataset Listing, and Dataset Detail/Preview pages

**Scheduled Next Milestones (Not Yet Implemented):**
- Column-level statistical profiling & computed `qualityScore` (`qualityScore` remains `null` until profiling runs)
- AI-assisted cleaning recommendation endpoints & approval state machine
- Persistent Workflow Builder, execution history jobs, and cleaned dataset export routes

## Prerequisites

- **Node.js** `>= 20.0.0`
- **npm** `>= 10.0.0`
- **MongoDB** (local instance or MongoDB Atlas URI)

## Getting Started

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**

   Copy the example files into `server/.env` and `client/.env`:
   ```bash
   cp server/.env.example server/.env
   cp client/.env.example client/.env
   ```
   Generate secure `JWT_SECRET` and `JWT_REFRESH_SECRET` values (minimum 32 characters each) for `server/.env`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
   ```
   Verify your environment files:
   ```bash
   npm run check:env
   ```

3. **Run development servers**
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API Health: `http://localhost:5000/api/v1/health`
   - Swagger API Docs: `http://localhost:5000/api/v1/docs`

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start both Express API and Vite frontend concurrently |
| `npm run dev:server` | Start only the backend API in watch mode |
| `npm run dev:client` | Start only the Vite frontend |
| `npm run build` | Build both server (`tsc`) and client (`vite build`) |
| `npm test` | Run backend (Vitest + Supertest + MongoMemoryServer) and frontend (Vitest + RTL) tests |
| `npm run typecheck` | Run TypeScript type checks across all workspaces |
| `npm run lint` | Run ESLint across the monorepo |
| `npm run format:check` | Verify Prettier formatting |
| `npm run check:env` | Validate required keys in `server/.env` and `client/.env` |

## Documentation

- [Architecture & Decisions](docs/architecture.md)
