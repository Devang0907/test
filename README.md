# Incident Dashboard (Full Stack)

System architecture:
<img width="2120" height="1148" alt="image" src="https://github.com/user-attachments/assets/e64f3308-9f68-47fd-b711-d90939490749" />

This repo contains:

- **Backend** (`backend/`): Express API + WebSocket server, Prisma (Postgres), and a BullMQ queue for critical-incident alerts.
- **Worker** (`backend/worker.js`): BullMQ worker that sends an email (real SMTP if configured, otherwise logs a mock email payload) and logs a Slack mock message.
- **Frontend** (`frontend/`): Next.js app that lists/creates/updates incidents and listens for realtime updates over WebSocket.

## Architecture (high level)

- **REST API** (backend): create/list incidents, update status, assign engineer
- **Realtime** (backend): WebSocket broadcast on incident changes (`ws://localhost:4000/ws`)
- **Database**: Postgres via Prisma (`Incident` model in `backend/prisma/schema.prisma`)
- **Queue**: Redis + BullMQ; when a **critical** incident is created, a job is enqueued to `incident-alerts`

## Prerequisites

- Node.js + npm
- Postgres database
- Redis (required if you want critical-incident alert jobs + the worker)

## Setup

### 1) Backend environment

Copy the example env file and adjust as needed:

```bash
cd backend
copy .env.example .env
```

Key variables (see `backend/.env.example`):

- **`DATABASE_URL`**: Postgres connection string (required)
- **`PORT`**: API port (default `4000`)
- **`CORS_ORIGIN`**: frontend origin allowed by CORS (default `http://localhost:3000`)
- **`REDIS_URL`**: Redis connection string (default `redis://localhost:6379`)
- **SMTP (optional)**: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`

Note: `API_TOKEN` is mentioned in `.env.example` but is **not currently enforced** by the backend.

Install dependencies:

```bash
cd backend
npm install
```

### 2) Database migrations (Prisma)

Run migrations and generate the Prisma client:

```bash
cd backend
npm run db:generate
npm run db:migrate
```

### 3) Frontend environment

Copy the example env file and adjust as needed:

```bash
cd frontend
copy .env.example .env.local
```

Install dependencies:

```bash
cd frontend
npm install
```

## Run (development)

Open **three** terminals.

### Terminal 1: Backend API + WebSocket

```bash
cd backend
npm run dev
```

Backend logs:

- API: `http://localhost:4000`
- WS: `ws://localhost:4000/ws`

### Terminal 2: Worker (optional but recommended)

This processes critical-incident alert jobs (needs Redis):

```bash
cd backend
npm run worker
```

### Terminal 3: Frontend

```bash
cd frontend
npm run dev
```

Open `http://localhost:3000`.

## API quick reference

Base URL: `http://localhost:4000`

- **GET** `/health`: checks DB connectivity
- **GET** `/incidents`: list incidents
  - Optional query params: `severity=low|medium|critical`, `q=<search text>`
- **POST** `/incidents`: create incident
  - Body: `{ "title": string, "severity": "low"|"medium"|"critical", "status"?: "open"|"investigating"|"resolved"|"closed", "assignedEngineer"?: string|null }`
- **PATCH** `/incidents/:id`: update status (optimistic concurrency)
  - Body: `{ "status": "...", "version": number }`
- **POST** `/incidents/:id/assign`: assign engineer (optimistic concurrency)
  - Body: `{ "engineer": string, "version": number }`

## Realtime events

The backend broadcasts JSON messages to all WS clients on `/ws`, for example:

- `{ "type": "incidents_changed", "action": "created" }`
- `{ "type": "incidents_changed", "action": "status_updated", "id": "<incidentId>" }`
- `{ "type": "incidents_changed", "action": "assigned", "id": "<incidentId>" }`

## Troubleshooting

- **CORS errors in browser**: ensure backend `CORS_ORIGIN` matches the frontend URL (usually `http://localhost:3000`).
- **Backend won’t start (DB error)**: verify Postgres is running and `DATABASE_URL` is correct, then re-run `npm run db:migrate`.
- **Worker not processing jobs**: verify Redis is running and `REDIS_URL` is reachable.

