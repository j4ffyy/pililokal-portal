# PILÌ Intern Portal

Full-stack intern operations portal for **PILÌ**, featuring dual-timezone attendance tracking, AI-assisted End of Day Statements, Google Sheets-ready Daily Metrics, request approvals, and team administration.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons
- **Backend:** Express (`server.ts`), Node `crypto` (`scrypt` password hashing + Bearer sessions)
- **AI:** `@google/genai` server-side routes for End of Day Statement formatting and structured Daily Metrics extraction

## Prerequisites

- [Node.js](https://nodejs.org/) **v20+** (v22 recommended) and **npm**
- A **Gemini API key** from [Google AI Studio](https://aistudio.google.com/) *(optional — required only for AI End of Day Statements and Daily Metrics extraction)*

## Setup Guide

### 1. Clone the repository

```bash
git clone https://github.com/j4ffyy/pililokal-portal.git
cd pililokal-portal
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Copy `.env.example` to `.env`:

**Windows (PowerShell):**
```powershell
Copy-Item .env.example .env
```

**macOS / Linux (Bash):**
```bash
cp .env.example .env
```

Open `.env` and fill in your values:

```env
GEMINI_API_KEY=your_actual_gemini_api_key_here
APP_URL=http://localhost:3000
PORT=3000
```

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | For AI features | API key used server-side for End of Day Statements and Daily Metrics extraction. If omitted, the rest of the portal still works. |
| `APP_URL` | No | Public deployment URL (defaults to `http://localhost:3000`). |
| `PORT` | No | Server port (defaults to `3000`). |

> **Security:** `.env` is ignored by Git (see `.gitignore`) and must never be committed. `GEMINI_API_KEY` is read only on the backend (`server.ts`) and is never exposed to the browser.

### 4. Start the development server

```bash
npm run dev
```

This starts the Express backend with Vite middleware via `tsx`. Open `http://localhost:3000` in your browser.

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server (Express + Vite middleware via `tsx`) |
| `npm run build` | Build the production frontend bundle into `dist/` |
| `npm start` | Start the server (`NODE_ENV=production` serves the built `dist/` folder) |
| `npm run lint` | Run TypeScript type-checking (`tsc --noEmit`) |
| `npm run clean` | Remove build artifacts (`dist/` and `server.js`) |

## Demo Accounts

Use any of the seeded accounts below to sign in locally:

| Role | Username | Password |
| --- | --- | --- |
| Intern | `intern` | `Intern@12345` |
| Department Head | `head` | `Head@12345` |
| Admin | `admin` | `Admin@12345` |

## Data Storage & Production Notes

- **In-memory storage:** Currently, all workspace data (`users`, `shifts`, `eods`, `metrics`, `reqs`, `audit`, `policy`, and `sessions`) lives in an in-memory `state` object in `server.ts`. **It is not stored in a database or in browser storage** — restarting the server resets all data back to the seeded demo state.
- **Before deploying to production:** Replace the in-memory `state` object with a persistent database (e.g., PostgreSQL / Neon or Firestore), configure environment variables in your host, and remove or rotate the seeded demo credentials.

## Planned Production Stack

To take the portal from prototype to production, the planned stack additions include:

- **Database:** PostgreSQL (e.g., Neon) or Firestore for persistent, scalable storage
- **Auth & Sessions:** Database-backed sessions or signed HTTP-only cookies, optional Google Workspace SSO / OAuth, and login rate limiting
- **File Storage:** Cloud object storage (e.g., S3, Cloudflare R2, or Firebase Storage) for proof attachments
- **Integrations & Alerts:** Google Sheets API for direct metric syncing, plus Slack webhooks / transactional email (e.g., Resend or Postmark)
- **Server Runtime & Monitoring:** Compiled Node production build (`dist/server.js`), `/api/health` endpoint, error monitoring (e.g., Sentry), and automated scheduled backups
- **Testing:** Unit and API integration tests (e.g., Vitest / Supertest) plus accessibility checks

## Production Roadmap (Backlog)

Prioritized backlog of features to implement next:

### Production Foundations (P0)

- **Persistent database** — Replace the in-memory `state` object in `server.ts` with PostgreSQL or Firestore so accounts, shifts, End of Day Statements, metrics, requests, and audit logs survive restarts and scale across instances.
- **Persistent sessions & real authentication** — Store sessions in the database (or switch to signed HTTP-only cookies / OAuth / Google Workspace SSO), remove seeded demo accounts before launch, and add rate limiting on `/api/auth/login`.
- **Production server build** — Compile `server.ts` to `dist/server.js` (or run via a clean Node runtime target) and add health check (`/api/health`) and error monitoring endpoints.
- **Password recovery** — Add email-based password reset links in addition to admin-issued temporary passwords.

### Core Workflow Enhancements (P1)

- **Direct Google Sheets sync** — Push Daily Metrics rows directly into PILÌ's shared Google Sheet instead of relying solely on copy-paste or CSV downloads.
- **Slack / Email notifications** — Send automated alerts for NCNS (no call, no show), approaching progressive discipline steps, pending dual-approvals, and submitted End of Day Statements.
- **Proof attachment uploads** — Let interns upload screenshots or medical/academic PDFs directly on Excuse lateness, Appeal, and Shift change requests (backed by cloud storage rather than pasted links).
- **Holiday & approved leave calendar** — Maintain shared company holidays and per-intern exam/leave dates so NCNS alerts and lateness points automatically skip approved days off.
- **Editable shift history (Admin/HR)** — Allow authorized admins to manually add or adjust missed shifts with mandatory audit-log reasons, beyond intern-initiated time corrections.
- **DTR PDF export & digital signatures** — Generate clean downloadable PDF DTRs with recorded intern/supervisor sign-off timestamps and status tracking.

### Reporting, Analytics & Usability (P2)

- **Weekly & monthly rollups** — Aggregate Daily Metrics and End of Day Statements into downloadable weekly/monthly summaries per intern and department.
- **Configurable metric platforms & categories** — Let admins manage the `PLATFORMS` taxonomy (currently hardcoded) directly from Settings as new tools or departments are added.
- **Pagination & date-range filtering** — Add date range pickers and pagination to Audit log, Saved reports, Shift history, and Requests as records grow.
- **End of Day submission reminders** — Flag missing End of Day Statements after an intern clocks out (or end-of-shift cutoff) inside Team metrics alerts.
- **Automated backups & CSV exports** — Schedule periodic backups and add CSV export for team attendance summaries, metrics history, and audit logs.
- **Accessibility & automated tests** — Add unit tests for the lateness/grace/90-day point engine, API integration tests for role scoping and dual-approval rules, and keyboard/screen-reader checks across modals and tables.

## Troubleshooting

- **AI features disabled or failing:** Confirm `GEMINI_API_KEY` is set in `.env` with no extra quotes or spaces, then restart `npm run dev`.
- **Port `3000` already in use:** Set a different `PORT` (e.g., `PORT=3001`) in `.env` and restart the server.
- **Changes disappeared after restart:** Expected while using the in-memory `state` in `server.ts`.

