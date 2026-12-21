# PILÌ Intern Portal

Full-stack intern operations portal for **PILÌ**, featuring dual-timezone attendance tracking, AI-assisted End of Day Statements, Google Sheets-ready Daily Metrics, request approvals, and team administration.

## Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Backend:** Express (`server.ts`), Node `crypto` (`scrypt` password hashing + Bearer sessions)
- **AI:** `@google/genai` server-side routes for End of Day Statement formatting and structured Daily Metrics extraction

## Getting Started

```bash
npm install
cp .env.example .env
```

Add your `GEMINI_API_KEY` to `.env`, then start the dev server:

```bash
npm run dev
```

The portal runs at `http://localhost:3000`.

## Scripts

- `npm run dev` — Run Express + Vite middleware server with `tsx`
- `npm run build` — Build frontend bundle into `dist/`
- `npm start` — Run the server (`NODE_ENV=production` serves `dist/`)
- `npm run lint` — Type-check with `tsc --noEmit`

## Demo Accounts

| Role | Username | Password |
| --- | --- | --- |
| Intern | `intern` | `Intern@12345` |
| Department Head | `head` | `Head@12345` |
| Admin | `admin` | `Admin@12345` |

> **Note:** The current backend stores workspace records in memory for fast prototyping. Before production rollout, replace the in-memory `state` object in `server.ts` with a persistent database (e.g., PostgreSQL or Firestore) and rotate/remove seeded demo credentials.

## Environment Variables

| Variable | Description |
| --- | --- |
| `GEMINI_API_KEY` | API key for server-side End of Day Statements and Daily Metrics extraction |
| `PORT` | Server port (defaults to `3000`) |
| `APP_URL` | Public deployment URL (optional) |
