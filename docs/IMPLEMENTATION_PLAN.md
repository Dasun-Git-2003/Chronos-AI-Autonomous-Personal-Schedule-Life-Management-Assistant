# Chronos AI — Architecture & Implementation Plan

## 1. Requirements Analysis

Chronos AI is an autonomous personal schedule and life management assistant inspired by JARVIS. It combines deterministic scheduling, recurrence math, conflict validation, and secure email/calendar integrations with a supervisor-based LangGraph agentic AI system.

### Key Architectural Principles
1. **Deterministic Core + Selective LLM Reasoning**:
   - Date arithmetic, recurrence expansion, leap-year birthday policies, priority scoring, free-slot calculation, conflict checks, idempotency keys, and email rendering are strictly deterministic Python functions.
   - LLMs (`AI_MODE=gemini`, with full `AI_MODE=mock` parity) are used only for intent parsing, natural language tool orchestration, task breakdown, narrative recommendations, and conversational synthesis.
2. **Defense-in-Depth Security**:
   - External calendar/email content is treated as untrusted data; prompt-injection safeguards prevent retrieved text from executing or authorizing tools.
   - All tool calls are validated via Pydantic schemas and ownership checks before execution.
   - Destructive or bulk operations (e.g., deleting calendar events, bulk rescheduling, sending ad-hoc emails) require explicit Human-in-the-Loop (HITL) approval.
   - OAuth tokens are encrypted at rest using Fernet (`TOKEN_ENCRYPTION_KEY`) and never exposed to the frontend or stored in conversational memory.
3. **Reliability & Idempotency**:
   - Dedicated scheduler process (`python -m app.scheduler.runner`) separate from FastAPI web workers, backed by PostgreSQL advisory/row locks and idempotency keys (`email_logs.idempotency_key`, `reminders.occurrence_key`) so restarts or retries never send duplicate briefings or reminders.
   - Full mock mode (`AI_MODE=mock`, `EMAIL_PROVIDER=mock`, `CALENDAR_PROVIDER=mock`) allows end-to-end local development and automated testing without paid APIs or external credentials.

---

## 2. Dependencies & Technical Risks

| Risk | Mitigation |
| :--- | :--- |
| **LLM Hallucinated Dates / Overlapping Schedules** | All relative dates are resolved deterministically against `user.timezone`; every AI-proposed schedule passes deterministic `validate_schedule_plan()` with bounded repair retries and deterministic fallback. |
| **Duplicate Daily Briefings / Reminders** | Unique constraints on `(user_id, idempotency_key)` in `email_logs` and `(user_id, occurrence_key)` in `reminders`, plus DB-backed job locks. |
| **Prompt Injection via External Calendar Descriptions** | Retrieved calendar descriptions/notes are wrapped as untrusted quoted data, sanitized, and never concatenated into system prompts; tool execution validates user ownership & HITL approval independently. |
| **Leap-Year (Feb 29) & Year-Boundary (Dec→Jan) Edge Cases** | Dedicated pure functions in `app/utils/dates.py` with explicit `feb28`/`mar1` leap-year policies and UTC-normalized timezone conversion tested explicitly. |
| **Free-Tier Hosting Sleep / Cron Drift** | Dedicated scheduler process for always-on Docker/VPS + GitHub Actions workflow trigger alternative with documented cron-delay expectations. |
| **Local Tests Without Running Postgres** | SQLAlchemy models use dialect-portable types (`Uuid`, `JSON().with_variant(JSONB, "postgresql")`) so Pytest runs cleanly against SQLite in CI/local sandboxes while Alembic & Docker Compose target PostgreSQL 16 (and Supabase-compatible Postgres). |

---

## 3. Phased Implementation Plan

### Phase 1 — Foundation
- Monorepo layout (`backend/`, `frontend/`, `docs/`, `scripts/`, `.github/workflows/`)
- FastAPI app, structured logging, security headers, CORS, rate limiting, health/ready endpoints
- SQLAlchemy 2.0 models (all 18 core tables + `scheduler_jobs`/`scheduler_locks`) & Alembic initial migration
- Authentication: Session/JWT + Dev login (`ENABLE_DEV_AUTH=true`) + Google OAuth entrypoints
- Core CRUD: Tasks, Categories, Special Events (birthdays, anniversaries, milestones), User Preferences
- React + Vite + TypeScript + Tailwind CSS + Shadcn-style UI shell (dark/light mode, collapsible sidebar, Overview dashboard, Tasks page, Special Dates page, Settings page)
- Seed script (`scripts/seed.py`) with fictional sample data
- Phase 1 unit + integration tests

### Phase 2 — Automation
- Deterministic recurrence engine (one-time, monthly, yearly, custom RRULE/intervals, leap-year policy, age/anniversary calculation)
- Deterministic priority scoring engine (`Critical`, `High`, `Medium`, `Low`)
- Free-slot finder, schedule generator, conflict detector, and deterministic validator
- Reminder engine with quiet hours, urgent exceptions, `occurrence_key` deduplication, retry backoff
- Responsive HTML + plain-text email templates (Daily Briefing, Evening Summary, Weekly Report, Reminders)
- Mock email provider + DB-backed `email_logs` with `idempotency_key`
- Dedicated APScheduler runner (`app/scheduler/runner.py`) with DB locks, missed-job recovery, graceful shutdown
- Email History page & Reminders page in frontend

### Phase 3 — External Integrations
- Full Google OAuth 2.0 flow with CSRF `state`, PKCE support, Fernet-encrypted token storage, and automatic refresh
- Gmail API provider (`EMAIL_PROVIDER=gmail`) with minimal `gmail.send` scope + verified recipient enforcement
- Google Calendar API provider (`CALENDAR_PROVIDER=google`) starting with `calendar.readonly`, incremental sync, external event ID mapping, conflict detection, and optional write scope upgrade
- Calendar page (FullCalendar: Month, Week, Day, List views, sync button, category/birthday/deadline indicators)

### Phase 4 — Agentic AI (LangGraph + Gemini)
- `AI_MODE=mock` (deterministic rule+template engine) & `AI_MODE=gemini` (LangChain + Google Gemini structured outputs)
- Typed `ChronosAgentState` LangGraph workflow with Supervisor + 9 specialized agent modules:
  - `supervisor.py`, `calendar_agent.py`, `task_agent.py`, `priority_agent.py`, `planning_agent.py`, `special_dates_agent.py`, `reminder_agent.py`, `memory_agent.py`, `email_agent.py`, `analytics_agent.py`
- Daily Briefing LangGraph workflow, Conversational Assistant workflow (with streaming & HITL approval/rejection), Special Event Reminder workflow
- Persistent `user_memories`, `conversations`, `conversation_messages`, `agent_execution_logs`
- Frontend AI Assistant page (streaming responses, tool activity summaries, structured task/schedule cards, approval controls), Schedule page (drag/time-block timeline, regenerate, approve), Memory page

### Phase 5 — Advanced Features
- Contacts CRUD & association with Special Events
- Goals CRUD & progress tracking
- Productivity Analytics service (deterministic completion rates, planned vs actual hours, category breakdown, overdue/postponed patterns)
- Evening Summary (9:00 PM) & Weekly Planning/Report (Sunday 7:00 PM)
- Optional Telegram Bot notification channel
- Frontend Contacts, Goals, and Analytics (Recharts) pages + full Settings (data export & account deletion)

### Phase 6 — Production Readiness
- Comprehensive Pytest suite (unit, integration, agent, edge cases: Dec->Jan, Feb 29, DST/timezones, duplicate reminders, expired tokens, scheduler restarts)
- Frontend Vitest + React Testing Library tests + Playwright E2E suite
- Dockerfiles (backend, frontend) + `docker-compose.yml` (frontend, backend, scheduler, postgres)
- GitHub Actions CI/CD workflows (lint, test, build, Docker, optional scheduled briefing)
- Complete `README.md` with 7 Mermaid diagrams & deployment guides (Vercel, Render/Fly/Railway, Supabase)

---

## 4. Database Schema (18 Core Tables + Scheduler Coordination)

1. `users`: `id`, `full_name`, `email` (unique), `timezone` (default `Asia/Colombo`), `profile_image`, `is_active`, `created_at`, `updated_at`
2. `user_preferences`: `id`, `user_id` (FK unique), `wake_up_time`, `sleep_time`, `working_hours_start`, `working_hours_end`, `preferred_study_time`, `default_task_duration`, `break_duration`, `daily_email_enabled`, `daily_email_time`, `evening_email_enabled`, `evening_email_time`, `weekly_report_enabled`, `weekly_report_time`, `quiet_hours_start`, `quiet_hours_end`, `calendar_write_enabled`, `telegram_enabled`, `created_at`, `updated_at`
3. `categories`: `id`, `user_id` (FK), `name`, `color`, `icon` (unique `(user_id, name)`)
4. `tasks`: `id`, `user_id` (FK), `title`, `description`, `category_id` (FK), `priority`, `priority_score`, `status`, `deadline`, `estimated_duration_minutes`, `actual_duration_minutes`, `scheduled_start`, `scheduled_end`, `recurrence_rule`, `parent_task_id` (self FK), `completed_at`, `postponed_count`, `created_at`, `updated_at`
5. `task_dependencies`: `id`, `task_id` (FK), `depends_on_task_id` (FK) (unique `(task_id, depends_on_task_id)`)
6. `calendar_events`: `id`, `user_id` (FK), `title`, `description`, `start_time`, `end_time`, `all_day`, `location`, `source`, `external_event_id`, `recurrence_rule`, `sync_status`, `created_at`, `updated_at`
7. `special_events`: `id`, `user_id` (FK), `contact_id` (nullable FK), `title`, `event_type`, `person_name`, `relationship`, `event_date` (MM-DD or YYYY-MM-DD anchor), `original_year` (nullable), `recurrence_rule`, `reminder_days` (JSON array), `leap_day_policy` (`feb28` | `mar1`), `notes`, `notification_enabled`, `created_at`, `updated_at`
8. `contacts`: `id`, `user_id` (FK), `name`, `relationship`, `birthday`, `email`, `interests`, `notes`, `created_at`, `updated_at`
9. `reminders`: `id`, `user_id` (FK), `task_id` (FK), `special_event_id` (FK), `calendar_event_id` (FK), `reminder_time`, `notification_channel`, `status`, `occurrence_key` (unique per user), `sent_at`, `retry_count`, `error_message`, `created_at`
10. `notifications`: `id`, `user_id` (FK), `title`, `message`, `notification_type`, `priority`, `is_read`, `created_at`
11. `daily_plans`: `id`, `user_id` (FK), `plan_date`, `generated_schedule` (JSON), `ai_recommendations` (JSON), `total_planned_minutes`, `status`, `created_at`, `updated_at` (unique `(user_id, plan_date)`)
12. `user_memories`: `id`, `user_id` (FK), `memory_type`, `memory_key`, `memory_value`, `source`, `confidence`, `created_at`, `updated_at`
13. `conversations`: `id`, `user_id` (FK), `title`, `created_at`, `updated_at`
14. `conversation_messages`: `id`, `conversation_id` (FK), `role`, `content`, `tool_calls` (JSON), `pending_approval` (JSON), `created_at`
15. `email_logs`: `id`, `user_id` (FK), `recipient`, `subject`, `email_type`, `delivery_status`, `idempotency_key` (unique), `provider_message_id`, `error_message`, `html_body`, `sent_at`, `created_at`
16. `agent_execution_logs`: `id`, `user_id` (FK), `workflow_name`, `execution_id`, `agent_name`, `execution_status`, `execution_duration_ms`, `token_usage` (JSON), `error_message`, `created_at`
17. `integration_accounts`: `id`, `user_id` (FK), `provider`, `encrypted_access_token`, `encrypted_refresh_token`, `token_expiry`, `granted_scopes`, `connection_status`, `sync_token`, `created_at`, `updated_at` (unique `(user_id, provider)`)
18. `goals`: `id`, `user_id` (FK), `title`, `description`, `target_date`, `progress`, `status`, `created_at`, `updated_at`
19. `scheduler_locks` & `scheduler_job_runs`: DB-backed distributed lock and job history for missed-job recovery and single-execution guarantees.

---

## 5. API Contracts (`/api/v1`)

All endpoints return consistent JSON (`application/json`) and enforce Bearer JWT / HTTP-only session authentication on user routes.
- **Auth**: `GET /auth/google`, `GET /auth/google/callback`, `POST /auth/dev-login` (when `ENABLE_DEV_AUTH=true`), `POST /auth/logout`, `GET /auth/me`
- **Tasks**: `GET/POST /tasks`, `GET/PATCH/DELETE /tasks/{id}`, `POST /tasks/{id}/complete`, `GET /tasks/today`, `GET /tasks/overdue`, `GET /tasks/upcoming`
- **Calendar**: `GET/POST /calendar/events`, `PATCH/DELETE /calendar/events/{id}`, `POST /calendar/sync`, `GET /calendar/free-slots`
- **Special Events**: `GET/POST /special-events`, `GET/PATCH/DELETE /special-events/{id}`, `GET /special-events/upcoming`, `GET /special-events/birthdays`, `GET /special-events/anniversaries`
- **Contacts & Goals**: `GET/POST /contacts`, `PATCH/DELETE /contacts/{id}`, `GET/POST /goals`, `PATCH/DELETE /goals/{id}`
- **Reminders & Notifications**: `GET/POST /reminders`, `PATCH/DELETE /reminders/{id}`, `GET /notifications`, `POST /notifications/{id}/read`
- **Planning**: `POST /plans/generate-daily`, `POST /plans/generate-weekly`, `GET /plans/today`, `GET /plans/{date}`, `POST /plans/reschedule`, `POST /plans/{id}/approve`
- **AI Assistant**: `POST /assistant/chat`, `POST /assistant/chat/stream`, `GET /assistant/conversations`, `GET /assistant/conversations/{id}`, `POST /assistant/approve-action`, `POST /assistant/reject-action`
- **Emails**: `POST /emails/send-daily-briefing`, `POST /emails/send-evening-summary`, `POST /emails/send-weekly-report`, `GET /emails/history`, `GET /emails/preview`
- **Memory**: `GET/POST /memories`, `PATCH/DELETE /memories/{id}`
- **Analytics**: `GET /analytics/daily`, `GET /analytics/weekly`, `GET /analytics/monthly`, `GET /analytics/productivity`
- **Settings**: `GET/PATCH /settings`, `GET /integrations`, `POST /integrations/google/connect`, `POST /integrations/google/disconnect`, `GET /settings/export`, `DELETE /settings/account`
- **System**: `GET /health`, `GET /ready`

---

## 6. LangGraph State Schema

```python
class ChronosAgentState(TypedDict):
    execution_id: str
    user_id: str
    conversation_id: str | None
    timezone: str
    current_time_utc: str
    user_message: str
    intent: str
    memories: list[dict[str, Any]]
    calendar_events: list[dict[str, Any]]
    tasks: list[dict[str, Any]]
    special_events: list[dict[str, Any]]
    proposed_tool_calls: list[dict[str, Any]]
    pending_approval: dict[str, Any] | None
    approval_status: Literal["not_required", "pending", "approved", "rejected"]
    tool_results: list[dict[str, Any]]
    draft_plan: dict[str, Any] | None
    validation_errors: list[str]
    repair_attempts: int
    assistant_response: str
    structured_cards: list[dict[str, Any]]
    error: str | None
```

---

## 7. Required External Credentials

| Service | Env Vars | Mock Alternative |
| :--- | :--- | :--- |
| Google Gemini API | `GEMINI_API_KEY`, `GEMINI_MODEL` | `AI_MODE=mock` |
| Google OAuth 2.0 | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | `ENABLE_DEV_AUTH=true` |
| Gmail API | Uses Google OAuth token (`gmail.send` scope) | `EMAIL_PROVIDER=mock` |
| Google Calendar API | Uses Google OAuth token (`calendar.readonly` / `calendar.events`) | `CALENDAR_PROVIDER=mock` |
| Telegram Bot (Optional) | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Disabled when unset |

---

## 8. Acceptance & Testing Criteria

- Backend unit, integration, and agent tests pass via `pytest`.
- Frontend unit/component tests pass via `vitest`.
- End-to-end flows pass via Playwright (mock mode).
- All 16 MVP acceptance criteria verified end-to-end without external API calls required during automated tests.
