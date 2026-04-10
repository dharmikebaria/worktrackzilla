# WorkTrackZilla — Employee Monitoring & Time Tracking System

WorkTrackZilla is a full-stack, multi-tenant employee monitoring platform. It captures work sessions, screenshots, web visits, and keystrokes from a desktop agent and presents the data through role-based dashboards for employees, managers, HR, and tenant admins.

---

## What It Does

- **Time tracking** — employees punch in/out; idle time is tracked automatically and stale sessions are auto-closed
- **Screenshot monitoring** — a desktop agent captures periodic screenshots and uploads them to S3/MinIO; admins configure frequency and visibility per tenant
- **Active window & web visit tracking** — the agent records which app/window is in focus and which URLs are visited
- **Keystroke logging** — per-window keystroke counts are captured for productivity metrics
- **Daily reports** — nightly Celery jobs aggregate each employee's active/idle seconds into daily summaries
- **Audit logging** — all admin actions are recorded in an immutable audit log
- **Role-based access** — four roles: `TENANT_ADMIN`, `MANAGER`, `HR`, `EMPLOYEE`; super-admin has cross-tenant access
- **Multi-tenancy** — each company has isolated data, configurable settings, and data-retention policies
- **Celery background jobs** — auto punch-out, nightly screen analysis, daily report generation, data retention

---

## Architecture

```
┌──────────────────────────────────────────────────────────────┐
│  Desktop Agent (Electron)                                     │
│  Screenshots · Active Window · Web Visits · Keystrokes        │
└───────────────────────────┬──────────────────────────────────┘
                            │ REST API (JWT via HTTP-only cookie)
┌───────────────────────────▼──────────────────────────────────┐
│  Backend  (Django 5 · DRF · Celery · Redis)                  │
│  Multi-tenant · JWT Auth · S3 Storage · PostgreSQL            │
└──────┬──────────────────────────┬────────────────────────────┘
       │                          │
       ▼                          ▼
 PostgreSQL 16               MinIO / AWS S3
 (primary data store)        (screenshot storage)
       │
       ▼
┌──────────────────────────────────────────────────────────────┐
│  Frontend  (Next.js 15 · React 19 · Material UI)             │
│  Employee Dashboard · Manager Dashboard · Reports             │
└──────────────────────────────────────────────────────────────┘
```

**Docker Compose services:**

| Service | Description | Port |
|---|---|---|
| `db` | PostgreSQL 16 | 5432 |
| `redis` | Redis 7 (Celery broker + result backend) | 6379 |
| `minio` | S3-compatible screenshot storage | 9000 / 9001 |
| `api` | Django ASGI app (gunicorn + uvicorn) | 8000 |
| `celery` | Celery worker | — |
| `celerybeat` | Celery beat scheduler | — |
| `web` | Next.js frontend | 3000 |

---

## Prerequisites

- [Docker](https://www.docker.com/) & [Docker Compose](https://docs.docker.com/compose/) (recommended)
- **Or**, for manual local development: Python 3.12+, Node.js 20+, PostgreSQL 16, Redis 7

---

## Quick Start (Docker)

```bash
git clone https://github.com/your-org/worktrackzilla.git
cd worktrackzilla

docker compose up --build
```

| URL | Service |
|---|---|
| `http://localhost:3000` | Frontend |
| `http://localhost:8000/api` | REST API |
| `http://localhost:9001` | MinIO Console (minioadmin / minioadmin) |

Create a superuser on first run:

```bash
docker compose exec api python manage.py createsuperuser
```

Seed demo data (optional):

```bash
docker compose exec api python manage.py seed_demo
```

---

## Local Development (Without Docker)

### Backend

```bash
cd backend

python -m venv .venv
.venv\Scripts\activate        # Windows
source .venv/bin/activate     # macOS/Linux

pip install -r requirements.txt

# Copy env template and fill in values
cp ../.env.example .env

python manage.py migrate
python manage.py runserver
```

### Frontend

```bash
cd frontend
npm install
echo "NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api" > .env.local
npm run dev
```

### Agent (Electron desktop client)

```bash
cd agent
npm install
npm start
```

---

## Environment Variables

Copy `.env.example` to `.env` in the project root and configure the values.

| Variable | Description | Default |
|---|---|---|
| `DJANGO_SECRET_KEY` | Django secret key | `dev-secret-key-change-this` |
| `DJANGO_DEBUG` | `1` = debug on, `0` = off | `1` |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated hostnames | `*` |
| `POSTGRES_HOST` | PostgreSQL host | `localhost` |
| `POSTGRES_PORT` | PostgreSQL port | `5432` |
| `POSTGRES_DB` | Database name | `worktrackzilla` |
| `POSTGRES_USER` | Database user | `worktrackzilla` |
| `POSTGRES_PASSWORD` | Database password | — |
| `CELERY_BROKER_URL` | Redis URL for Celery | `redis://localhost:6379/0` |
| `CELERY_RESULT_BACKEND` | Celery result backend | same as broker |
| `S3_ENDPOINT_URL` | MinIO / S3 endpoint | `http://localhost:9000` |
| `S3_ACCESS_KEY` | S3 access key | `minioadmin` |
| `S3_SECRET_KEY` | S3 secret key | `minioadmin` |
| `S3_BUCKET_NAME` | Bucket for screenshots | `worktrackzilla` |
| `CORS_ALLOWED_ORIGINS` | Comma-separated origins | `http://localhost:3000` |
| `EMAIL_HOST` | SMTP hostname | — |
| `EMAIL_PORT` | SMTP port | `465` |
| `EMAIL_HOST_USER` | SMTP login | — |
| `EMAIL_HOST_PASSWORD` | SMTP password | — |
| `FRONTEND_URL` | Used in invitation emails | `http://localhost:3000` |

For the **Next.js frontend**, create `frontend/.env.local`:

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api
```

---

## Data Models

| Model | Description |
|---|---|
| `Tenant` | A company / organisation |
| `TenantSettings` | Per-tenant config (screenshot interval, idle timeout, data retention) |
| `Department` | Department within a tenant |
| `User` | Custom user model — email login, soft delete, invitation tokens |
| `EmployeeProfile` | Links a user to a tenant, department, manager, and role |
| `TimeLog` | Clock-in / clock-out records with active and idle seconds |
| `Screenshot` | S3 key + metadata for each captured screenshot |
| `ScreenMatch` | Similarity score between screenshot pairs (duplicate/idle detection) |
| `DailyReport` | Aggregated daily activity per employee |
| `AuditLog` | Immutable record of all admin/manager actions |
| `ExportJob` | CSV / Excel / PDF export request records |
| `AgentHeartbeat` | Last-seen timestamp per agent (online/offline status) |
| `WebVisit` | URL + title + timestamp for each page visited by an employee |
| `KeystrokeLog` | Per-window keystroke count captured by the agent |

---

## User Roles

| Role | Access |
|---|---|
| `SUPER_ADMIN` | Full cross-tenant access via Django admin |
| `TENANT_ADMIN` | Full access to their tenant's data and settings |
| `MANAGER` | View and export data for their direct reports |
| `HR` | View employee time and activity data |
| `EMPLOYEE` | View their own data only |

---

## Background Jobs (Celery Beat)

| Job | Schedule | Description |
|---|---|---|
| `auto_punch_out_stale_sessions` | Every 5 minutes | Closes sessions idle beyond the tenant's timeout |
| `compute_screen_matching_for_day` | Daily at 01:00 | Computes screenshot similarity scores |
| `generate_daily_reports_for_day` | Daily at 02:00 | Aggregates activity into `DailyReport` records |
| `apply_data_retention` | Daily at 03:00 | Deletes records older than the tenant retention policy |

---

## Project Structure

```
worktrackzilla/
├── backend/                       # Django REST API
│   ├── config/
│   │   ├── settings.py            # All settings — fully env-driven
│   │   ├── urls.py
│   │   ├── celery.py
│   │   ├── wsgi.py
│   │   └── asgi.py
│   ├── core/                      # Main Django app
│   │   ├── models.py              # All data models
│   │   ├── views.py               # API views
│   │   ├── urls.py                # API routes
│   │   ├── permissions.py         # Role-based DRF permissions
│   │   ├── authentication.py      # Cookie-based JWT authentication
│   │   ├── storage.py             # S3/MinIO presigned URL helpers
│   │   ├── audit.py               # Audit log helper
│   │   ├── tasks.py               # Celery background tasks
│   │   ├── middleware.py          # Tenant isolation middleware
│   │   ├── managers.py            # Custom user manager
│   │   ├── serializers.py         # DRF serializers
│   │   └── management/commands/
│   │       └── seed_demo.py       # Demo data seeder
│   ├── requirements.txt
│   ├── Dockerfile
│   └── entrypoint.sh
├── frontend/                      # Next.js 15 web app
│   ├── src/
│   │   ├── app/                   # App Router pages
│   │   │   ├── page.tsx           # Root / redirect
│   │   │   ├── login/page.tsx     # Login page
│   │   │   ├── app/page.tsx       # Employee dashboard
│   │   │   └── manager/page.tsx   # Manager dashboard
│   │   ├── components/
│   │   │   ├── EmployeesTable.tsx
│   │   │   ├── auth/RequireRole.tsx
│   │   │   └── reports/UserTimeReportTable.tsx
│   │   └── lib/auth.ts
│   ├── package.json
│   └── Dockerfile
├── agent/                         # Electron desktop agent
│   ├── src/
│   │   ├── main.js                # Electron main process
│   │   └── preload.js             # Context bridge (IPC)
│   └── index.html
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

---

## Security Notes

Before deploying to production:

- Set `DJANGO_DEBUG=0` and use a strong `DJANGO_SECRET_KEY`
- Set `DJANGO_ALLOWED_HOSTS` to your actual domain(s)
- Set `SESSION_COOKIE_SECURE=True` and `CSRF_COOKIE_SECURE=True` in `settings.py`
- Replace MinIO with AWS S3 (set real S3 credentials, remove `S3_ENDPOINT_URL`)
- Use a managed PostgreSQL instance instead of the Docker default
- Configure a production SMTP provider for invitation and notification emails

---

## License

This project is proprietary. All rights reserved.
