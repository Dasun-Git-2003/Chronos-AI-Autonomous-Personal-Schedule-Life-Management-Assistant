# Chronos AI — Autonomous Personal Schedule & Life Management Assistant

Chronos AI is a production-ready, JARVIS-inspired personal schedule and life management assistant built with **FastAPI**, **LangGraph**, **Google Gemini**, **PostgreSQL**, and **React + TypeScript**. It combines deterministic date/recurrence/scheduling validation with specialized LangGraph agents, persistent memory, human-in-the-loop (HITL) approvals, automated daily email briefings, and Google Calendar/Gmail integrations.

---

## Key Features

- **Supervisor-Based LangGraph Architecture**: Coordinated multi-agent routing across Calendar, Task, Priority, Planning, Special Dates, Reminder, Memory, Email, and Productivity Analytics agents.
- **Deterministic Core + Selective AI**: Recurrence math, leap-year birthday policies (`feb28` / `mar1`), priority scoring, conflict detection, free-slot calculation, and email idempotency are strictly deterministic; LLMs are used only for intent parsing, structured tool orchestration, and grounded recommendations.
- **Full Mock Mode Parity**: Run the entire stack locally and execute automated tests without paid API keys using `AI_MODE=mock`, `EMAIL_PROVIDER=mock`, and `CALENDAR_PROVIDER=mock`.
- **Automated Daily Briefings, Evening Summaries & Weekly Reports**: Dedicated APScheduler service (`python -m app.scheduler.runner`) with DB-backed distributed locks, missed-job catch-up, quiet hours, and idempotency keys preventing duplicate deliveries.
- **Google OAuth 2.0, Gmail & Calendar Sync**: PKCE OAuth flow, Fernet-encrypted token storage, automatic token refresh, incremental Calendar `syncToken` support, and minimal `gmail.send` + `calendar.readonly` scopes.
- **Human-in-the-Loop & Prompt Injection Defense**: Destructive or bulk actions pause for explicit user approval; external calendar descriptions and inputs are sanitized before LLM exposure.
- **Modern Dark/Light Dashboard**: 13-section workspace featuring Overview, AI Assistant, My Schedule, FullCalendar, Tasks (List & Kanban), Special Dates, Contacts, Reminders, Goals, Recharts Analytics, Email History + HTML preview, Memory, and Settings.

---

## System Architecture

```mermaid
flowchart TB
    UI["React + Vite + TypeScript UI"] -->|REST / SSE| API["FastAPI Backend (/api/v1)"]
    API --> AUTH["JWT + Google OAuth 2.0 + Security Middleware"]
    API --> LG["LangGraph Supervisor & Workflows"]
    API --> SVC["Deterministic Core Services"]
    SCHED["Dedicated APScheduler Runner"] --> SVC
    SCHED --> LG
    LG --> GEMINI["Google Gemini API / Mock AI"]
    SVC --> DB[("PostgreSQL / Supabase")]
    SVC --> GCAL["Google Calendar API / Mock"]
    SVC --> GMAIL["Gmail API / Mock"]
    SVC --> TG["Telegram Bot API (Optional)"]
```

---

## LangGraph Agent Workflow

```mermaid
flowchart TD
    START(["User Command"]) --> MEM["Load Persistent Memory"]
    MEM --> INTENT["Classify Intent (Gemini / Deterministic Fallback)"]
    INTENT --> CLARIFY{"Missing Info or Security Block?"}
    CLARIFY -- Yes --> RESP["Return Clarification / Security Refusal"]
    CLARIFY -- No --> GATE{"Requires HITL Approval?"}
    GATE -- Yes --> PAUSE["Persist Pending Approval & Pause"]
    GATE -- No --> EXEC["Supervisor Executes Validated Tool"]
    EXEC --> SAVE["Save Conversation & Execution Log"]
    SAVE --> END(["Return Response + Structured Cards"])
```

---

## Daily Email Briefing Workflow

```mermaid
flowchart TD
    START(["06:00 Local Time Trigger"]) --> PREF["Load User Preferences & Timezone"]
    PREF --> CTX["Fetch Calendar Events, Tasks, Deadlines, Special Dates"]
    CTX --> PRIO["Run Deterministic Priority Scoring"]
    PRIO --> PLAN["Find Free Slots & Generate Daily Plan"]
    PLAN --> VAL{"Validate Zero Overlaps & Buffers"}
    VAL -- Invalid --> REP["Bounded Repair Retry (Max 2)"]
    REP --> VAL
    VAL -- Valid --> REC["Generate Grounded Recommendations"]
    REC --> RENDER["Render Responsive HTML & Plain-Text Template"]
    RENDER --> IDEM{"Idempotency Key Already Sent?"}
    IDEM -- Yes --> SKIP["Skip Duplicate Delivery"]
    IDEM -- No --> SEND["Send via Gmail API / Mock Provider"]
    SEND --> LOG["Record EmailLog & Execution Status"]
```

---

## Special Event Reminder Workflow

```mermaid
flowchart TD
    START(["15-Min Reminder Sweep"]) --> FETCH["Load Active Special Events"]
    FETCH --> OCC["Calculate Next Occurrence (Leap Policy: Feb 28 / Mar 1)"]
    OCC --> DATES["Compute Reminder Dates (30d, 14d, 7d, 3d, 1d, 0d)"]
    DATES --> DEDUP{"Check occurrence_key in reminders"}
    DEDUP -- Exists --> SKIP["Prevent Duplicate Reminder"]
    DEDUP -- Due & New --> QUIET{"In Quiet Hours & Not Urgent?"}
    QUIET -- Yes --> DEFER["Wait Until Quiet Hours End"]
    QUIET -- No --> DISPATCH["Send In-App / Email / Telegram"]
    DISPATCH --> RECORD["Update Reminder Status & Retry Count"]
```

---

## Database Entity Relationship Diagram

```mermaid
erDiagram
    users ||--|| user_preferences : has
    users ||--o{ categories : owns
    users ||--o{ tasks : owns
    categories ||--o{ tasks : categorizes
    tasks ||--o{ task_dependencies : depends_on
    users ||--o{ calendar_events : owns
    users ||--o{ contacts : owns
    contacts ||--o{ special_events : linked_to
    users ||--o{ special_events : owns
    users ||--o{ reminders : receives
    users ||--o{ notifications : views
    users ||--o{ daily_plans : plans
    users ||--o{ user_memories : stores
    users ||--o{ conversations : has
    conversations ||--o{ conversation_messages : contains
    users ||--o{ email_logs : tracks
    users ||--o{ integration_accounts : connects
    users ||--o{ goals : tracks
```

---

## Google OAuth 2.0 Authentication Flow

```mermaid
sequenceDiagram
    actor User
    participant FE as React Frontend
    participant API as FastAPI /api/v1/auth
    participant Google as Google OAuth 2.0
    participant DB as PostgreSQL

    User->>FE: Click "Continue with Google"
    FE->>API: GET /auth/google
    API-->>FE: Authorization URL + CSRF state + PKCE challenge
    FE->>Google: Redirect user to consent screen
    Google-->>API: Callback with code & state
    API->>API: Validate state & PKCE verifier
    API->>Google: Exchange code for access & refresh tokens
    API->>DB: Upsert User + Fernet-encrypt tokens in integration_accounts
    API-->>FE: Issue Chronos JWT + HTTP-only cookie
```

---

## Deployment Architecture

```mermaid
flowchart LR
    USER["Browser / Mobile"] --> VERCEL["Vercel (React Static SPA)"]
    VERCEL -->|/api/v1| BACKEND["Render / Fly / Railway (FastAPI Container)"]
    SCHED["Dedicated Worker Container (APScheduler)"] --> SUPABASE[("Supabase PostgreSQL")]
    BACKEND --> SUPABASE
    GHA["GitHub Actions (Alternative Cron Trigger)"] -.-> SUPABASE
```

---

## Technology Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS v4, Shadcn-style UI primitives, Lucide Icons, Framer Motion, TanStack Query, React Router, FullCalendar, Recharts.
- **Backend**: Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, PostgreSQL (`psycopg`), APScheduler, Jinja2.
- **Agentic AI**: LangGraph, LangChain Core, `langchain-google-genai` (Gemini API), deterministic fallback engine.
- **Testing & CI**: Pytest, Ruff, Vitest, React Testing Library, Playwright, GitHub Actions, Docker Compose.

---

## Local Development Setup (Mock Mode — Zero Paid APIs Needed)

### 1. Environment Configuration
```bash
cp .env.example .env
```
By default, `.env.example` runs in safe mock mode (`AI_MODE=mock`, `EMAIL_PROVIDER=mock`, `CALENDAR_PROVIDER=mock`, `ENABLE_DEV_AUTH=true`).

### 2. Backend Setup
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
python ../scripts/seed.py
uvicorn app.main:app --reload --port 8000
```
In a second terminal, start the dedicated scheduler process:
```bash
cd backend
python -m app.scheduler.runner
```

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` and click **Enter Chronos Workspace**.

---

## External Integrations Setup (Production)

### Google OAuth 2.0, Gmail API & Google Calendar API
1. Create a project in [Google Cloud Console](https://console.cloud.google.com/).
2. Enable **Google Calendar API** and **Gmail API**.
3. Configure the OAuth Consent Screen and create an **OAuth 2.0 Web Client ID** with redirect URI:
   - Local: `http://localhost:8000/api/v1/auth/google/callback`
   - Production: `https://<your-backend-domain>/api/v1/auth/google/callback`
4. Set environment variables:
   ```env
   GOOGLE_CLIENT_ID=your-client-id
   GOOGLE_CLIENT_SECRET=your-client-secret
   EMAIL_PROVIDER=gmail
   CALENDAR_PROVIDER=google
   TOKEN_ENCRYPTION_KEY=<generate-via-Fernet.generate_key()>
   ```

### Google Gemini API
1. Generate a key in Google AI Studio.
2. Set:
   ```env
   AI_MODE=gemini
   GEMINI_API_KEY=your-gemini-api-key
   GEMINI_MODEL=gemini-2.5-flash
   ```

---

## Docker Compose Setup

```bash
cp .env.example .env
docker compose up --build -d
```
Services started:
- `postgres` (`5432`) with persistent volume `chronos_pgdata`
- `backend` (`8000`) running Alembic migrations + FastAPI
- `scheduler` running `python -m app.scheduler.runner`
- `frontend` (`5173`) Nginx SPA with `/api/` reverse proxy

---

## Testing

### Backend Unit, Integration, Agent & Edge-Case Tests
```bash
cd backend
ruff check app tests
pytest tests/ -v
```

### Frontend Unit & Component Tests
```bash
cd frontend
npm test
npm run build
```

### End-to-End Tests (Playwright)
With backend (`uvicorn`) and frontend (`npm run dev`) running in mock mode:
```bash
cd frontend
npx playwright test
```

---

## Deployment & Free-Tier Considerations

- **Frontend**: Deploy `frontend/` to **Vercel** (`VITE_API_URL=https://<backend-url>/api/v1`).
- **Database**: Create a **Supabase** PostgreSQL database and use its connection string as `DATABASE_URL` (`postgresql+psycopg://...`).
- **Backend + Scheduler**: Deploy `backend/Dockerfile` to Render, Railway, or Fly.io.
- **Free-Tier Limitations**: Free web instances (e.g., Render Free) sleep after inactivity and do not guarantee exact-minute background cron execution. Use either a dedicated always-on worker or the included `.github/workflows/daily-briefing.yml` workflow (noting that GitHub Actions cron triggers may experience several minutes of queue delay).

---

## Security Controls

- JWT authentication with `iss` validation and HTTP-only cookies.
- Fernet encryption at rest for Google OAuth access & refresh tokens (`TOKEN_ENCRYPTION_KEY`).
- Sensitive data redaction in structured JSON logs (`SECRET_KEY`, `Bearer` tokens, API keys).
- Prompt injection filtering on external calendar descriptions and user inputs.
- Credential-exclusion guardrails in `MemoryAgent` (passwords/API keys/tokens are rejected).
- Verified recipient enforcement in `EmailAgent` and `Gmail` client (`recipient == user.email`).
- Security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`) and sliding-window rate limiting.

---

## Troubleshooting

- **SQLite vs PostgreSQL**: Local tests run on in-memory SQLite (`tests/conftest.py`), while Docker Compose and production target PostgreSQL 16+. Run `alembic upgrade head` whenever switching databases.
- **OAuth Redirect Mismatch**: Ensure `GOOGLE_REDIRECT_URI` matches the exact URL registered in Google Cloud Console.
- **Mock Emails Not Appearing in Inbox**: When `EMAIL_PROVIDER=mock`, emails are intentionally recorded in `email_logs` with `delivery_status="mock_sent"` and previewable in the **Email History** UI without sending external emails.

---

## Future Extensions

The modular service and LangGraph architecture is designed to support voice input/output (STT/TTS), Flutter mobile clients, habit tracking, finance reminders, weather context, and smart home automations in future iterations.
