# MetroCare — Hospital Patient Queue, Bed Availability & Admission Management System

[![CI Status](https://github.com/Ar1es-XD/AP-Project/actions/workflows/ci.yml/badge.svg)](https://github.com/Ar1es-XD/AP-Project/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/Node.js-20_LTS-green.svg)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-5.x-blue.svg)](https://expressjs.com/)
[![React](https://img.shields.io/badge/React-18-61dafb.svg)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688.svg)](https://fastapi.tiangolo.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791.svg)](https://www.postgresql.org/)

A production-grade, real-time hospital operations platform designed to solve overcrowding in outpatient (OPD) waiting areas and eliminate race conditions during inpatient bed allocations and emergency transfers. The system manages daily clinical queues, guarantees conflict-free bed reservations under high concurrency, and delivers regional capacity coordination across sister hospital networks.

* **Live Web Application:** [https://metrocare-web.vercel.app](https://metrocare-web.vercel.app)
* **Live API Service:** [https://metrocare-api.vercel.app](https://metrocare-api.vercel.app)
* **API Health Check:** [https://metrocare-api.vercel.app/health](https://metrocare-api.vercel.app/health)

Built for the **Advanced Programming (AP)** and **Data Engineering / DBMS (DE)** curricula by a **team of three**, strictly dividing all development work equally (33.3% / 33.3% / 33.3%) across **HTML, CSS, JavaScript (React + Node.js), and Python (FastAPI + Analytics)**.

---

## Academic Master Documentation

> 📘 **Master Curriculum Reference:**  
> For the complete, source-verified mapping of every AP and DE syllabus requirement to exact files, functions, and database queries, see:  
> **[AP & DE Concepts, Architecture & System Workflow Guide](documentation/AP_DE_CONCEPTS_AND_ARCHITECTURE.md)**

Additional project deliverables:
* **[Project Proposal & Equal Work Distribution](documentation/Hospital_Management_System_Proposal.md)**
* **[10-Day Build Plan & Execution Timeline](documentation/Hospital_Queue_Bed_Management_10_Day_Build_Plan.md)**
* **[Entity-Relationship Diagram (SVG)](documentation/er_diagram.svg)**
* **[Complete Specification Document (PDF)](documentation/Hospital_Management_System_Complete_Specification.pdf)**

---

## 1. System Architecture

MetroCare employs a hybrid dual-backend microservice architecture:

* **Clinical Frontend:** React 18 SPA built with Vite, Tailwind CSS, Lucide icons, and resilient clinical safe-polling (`usePolling`) that eliminates screen-blanking and layout thrashing.
* **Primary Operational API:** Node.js 20 LTS with Express 5, raw PostgreSQL connection pooling (`pg.Pool`), `node-pg-migrate` versioned migrations, atomic `withTransaction()` lifecycle handlers, and an in-process `EventEmitter` domain bus (`DomainEventBus`).
* **Mathematical Analytics Microservice:** Python 3.11 with FastAPI executing statistical simulations: multi-server Erlang-C wait-time estimation ($M/M/c$), log-normal bed turnover/ALOS forecasting, and distance-decayed Regional Healthcare Strain Index (HSI) optimization.
* **Database & Persistence:** Supabase PostgreSQL 16 with composite foreign keys for tenant isolation, filtered partial unique indexes for invariant enforcement, and BCNF-compliant relational modeling.

```
                     ┌─────────────────────────────────────────┐
                     │          React 18 + Vite SPA            │
                     │  (Wards, Beds, Waitlist, Triage, City)  │
                     └────────────────────┬────────────────────┘
                                          │ HTTP / REST (JWT)
                                          ▼
                     ┌─────────────────────────────────────────┐
                     │       Node.js / Express 5 API           │
                     │ (10-Stage Pipeline: Auth, Beds, Queues) │
                     └───────┬─────────────────────────┬───────┘
         Raw pg Pool / TLS   │                         │ HTTP + X-Internal-Secret
                             ▼                         ▼
┌──────────────────────────────────────┐     ┌───────────────────────────────────┐
│        Supabase PostgreSQL 16        │     │    Python + FastAPI Analytics     │
│ (ACID Transactions, Row Locks, CTEs) │     │ (Erlang-C, ALOS, Strain Optimizer)│
└──────────────────────────────────────┘     └───────────────────────────────────┘
```

---

## 2. Team & Equal Work Distribution (33.3% Share per Teammate)

To satisfy academic rubric requirements, every teammate owns one operational domain end-to-end and contributes an equal share across all core technologies:

| Member | Operational Domain | HTML (Markup & Semantics) | CSS (Tokens & Layout) | JavaScript (Full-Stack) | Python (Analytics & Models) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Person A**<br>**Ishika** | **Beds, Inpatient Admissions & Housekeeping** | Semantic Ward grid, bed card templates, admission/transfer/discharge drawer forms, turnaround logs | Ward auto-fitting CSS grid, bed status badges (`Badge.jsx`), turnaround alert counters | Inpatient bed state machine (`bedStateMachine.js`), `beds.js` routes with `SELECT ... FOR UPDATE SKIP LOCKED`, housekeeping workflows | `bed_analytics.py`: Bed turnover & Average Length of Stay (ALOS) modeling, ward exhaustion rate |
| **Person B**<br>**Aarpan** | **OPD Queue, Triage & Doctor Sessions** | Doctor calling console, public waiting-room kiosk layout (tokens only, zero PHI), digital token slip | High-contrast public kiosk theme (WCAG AAA), active token pulse animation, wait-time pills | Queue state machine, `queue.service.js`, SSE event broadcaster (`queueEvents.js`), atomic token sequence generator | `main.py` & Erlang-C multi-server ($M/M/c$) wait-time engine, dynamic priority aging offsets |
| **Person C**<br>**Chinmaya** | **Platform, Auth, Patients & Regional View** | App shell (`header`, `nav`, sidebar drawer), login & lockout alert banners, patient intake form, city comparison tiles | Root design tokens, responsive app shell, accessible inputs, login shake keyframes | 10-stage Express 5 middleware pipeline (`app.js`), Argon2id auth (`auth.service.js`), `patient.service.js` (E.164 normalization, cycle-safe merge), idempotency guard | `city_analytics.py`: City Healthcare Strain Index (HSI), optimal referral recommendation routing |

---

## 3. Repository Structure

```text
ap-project/
├── api/                           # Core Node.js / Express 5 API
│   ├── src/
│   │   ├── server.js              # HTTP server & graceful shutdown listener
│   │   ├── app.js                 # 10-stage middleware pipeline & route mounting
│   │   ├── controllers/           # HTTP controllers (auth, patient, city, queue)
│   │   ├── services/              # Pure domain services & database queries
│   │   ├── routes/                # Modular Express routers (beds, waitlist, housekeeping, admin, etc.)
│   │   ├── middleware/            # AuthGuard, RBAC, IdempotencyGuard, RateLimit, ErrorHandler
│   │   └── lib/                   # db.js (withTransaction), audit.js, events.js, errors.js, bedStateMachine.js
│   ├── tests/                     # Zero-dependency test runner suites (node:test & node:assert/strict)
│   │   ├── beds.test.js           # Bed state machine transition unit tests
│   │   ├── patientValidation.test.js # E.164 phone & biological DOB validation tests
│   │   └── concurrency.test.js    # 20-client concurrent admit stress tests against 5 beds
│   └── package.json
├── analytics/                     # Python 3.11 + FastAPI Analytics Microservice
│   ├── main.py                    # Microservice setup, secret guard, route mounts, Erlang-C
│   ├── requirements.txt           # fastapi, uvicorn, pydantic, pytest
│   ├── core/
│   │   ├── bed_analytics.py       # Inpatient turnover & log-normal ALOS forecasting (Ishika)
│   │   └── city_analytics.py      # Regional strain index (HSI) & referral optimizer (Chinmaya)
│   └── routers/                   # Modular FastAPI sub-routers (bed_router, city_router)
├── web/                           # React 18 + Vite Frontend Application
│   ├── src/
│   │   ├── components/            # Reusable UI components (AppShell, Badge, Sheet, PatientPicker)
│   │   ├── context/               # Global state providers (AuthContext, ToastContext)
│   │   ├── hooks/                 # Custom React hooks (usePolling, useSyncReporter)
│   │   ├── lib/                   # apiClient.js, format.js, routes.js, analytics.js
│   │   ├── pages/                 # Route views (LoginPage, BedsPage, PatientsPage, WaitlistPage, etc.)
│   │   └── styles/                # Tailwind CSS & design tokens
│   ├── index.html
│   └── vite.config.js
├── db/
│   └── migrations/                # Version-controlled SQL migrations (node-pg-migrate)
│       ├── 001_identity_core.sql
│       ├── 002_ward_bed_assignment.sql
│       ├── 003_queue_core.sql
│       ├── 004_waitlist_housekeeping.sql
│       ├── 005_admission.sql
│       ├── 006_city_referral_and_capacity.sql
│       ├── 007_referral_replay_and_revocation.sql
│       └── 007_waitlist_composite_fk.sql
├── documentation/                 # Technical documentation & academic deliverables
│   ├── AP_DE_CONCEPTS_AND_ARCHITECTURE.md # Master academic guide (AP + DE mappings)
│   ├── Hospital_Management_System_Proposal.md # Project proposal & rubric distribution
│   ├── Hospital_Queue_Bed_Management_10_Day_Build_Plan.md # 10-day build plan
│   └── er_diagram.svg             # Relational ER diagram
└── .github/
    └── workflows/
        └── ci.yml                 # GitHub Actions CI (postgres:16 container + npm test)
```

---

## 4. Key Engineering Highlights

### Advanced Programming (AP) Highlights
* **10-Stage Express 5 Middleware Pipeline:** Enforces sequential correlation ID injection, security hardening (`helmet`), multi-origin CORS, rate-limiting, body parsers, diagnostics, sub-routers, 404 fallback, and 4-argument centralized error handling.
* **Cryptographic Guarantees:** Uses `node:crypto` for RFC-4122 correlation UUIDs, SHA-256 request hashing for idempotent referral replay, and Argon2id with constant-time dummy verification to defeat timing side-channel attacks.
* **Domain Event Bus:** Subclassed `DomainEventBus extends EventEmitter` decoupling synchronous HTTP request/response handlers from asynchronous audit logging, telemetry, and notifications.
* **Resilient Client Polling:** Custom React hook `usePolling` prevents layout thrashing and screen blanking by preserving cached data during transient network blips and surfacing a discreet connection status pill.

### Data Engineering & DBMS (DE) Highlights
* **Relational Normalization:** Complete Boyce-Codd Normal Form (BCNF) compliance across all 15+ database entities, ensuring zero redundant data storage and eliminating insertion/update/deletion anomalies.
* **Multi-Layer Concurrency Defense:** Combines explicit ACID transactions (`withTransaction`), pessimistic row-level locks (`SELECT ... FOR UPDATE SKIP LOCKED`), optimistic `row_version` checks, and PostgreSQL transaction advisory locks (`pg_advisory_xact_lock`).
* **Filtered Partial Unique Indexes:** Enforces critical business invariants natively at the database engine level:
  * Single active occupant per physical bed: `bed_assignment (bed_id) WHERE released_at IS NULL`
  * Single active inpatient admission per patient: `admission (patient_id) WHERE status = 'ACTIVE'`
* **Advanced SQL Analytics:** High-performance multi-CTE analytical view (`v_hospital_capacity`) leveraging conditional `COUNT(...) FILTER (WHERE ...)` aggregations, division-by-zero protection (`CASE WHEN ... > 0`), and strict zero-PHI privacy compliance.
* **Graph Cycle Prevention:** Recursive Common Table Expression (`WITH RECURSIVE`) in `mergePatients` preventing circular loops when merging duplicate patient records.

---

## 5. Getting Started

### 5.1 Prerequisites
* **Node.js** v20.x or higher & `npm`
* **Python** 3.10+ & `pip`
* **PostgreSQL** 16+ (or Supabase instance)

### 5.2 Environment Setup
1. **API Configuration:**
   ```bash
   cp api/.env.example api/.env
   # Configure DATABASE_URL, JWT_SECRET, and WEB_ORIGIN in api/.env
   ```
2. **Web Configuration:**
   ```bash
   cp web/.env.example web/.env
   # Configure VITE_API_URL in web/.env
   ```

### 5.3 Database Setup & Migrations
From the repository root:
```bash
cd api
npm install
npm run migrate up
```

### 5.4 Starting the Development Services
* **Node.js Core API:**
  ```bash
  cd api
  npm run dev
  # API listening on http://localhost:3000 (Health check: http://localhost:3000/health)
  ```
* **React Web Frontend:**
  ```bash
  cd web
  npm install
  npm run dev
  # Web application running on http://localhost:5173
  ```
* **Python Analytics Microservice (Optional):**
  ```bash
  cd analytics
  python3 -m venv venv
  source venv/bin/activate
  pip install -r requirements.txt
  uvicorn main:app --reload --port 8000
  # Analytics service running on http://localhost:8000 (Docs: http://localhost:8000/docs)
  ```

---

## 6. Testing & Quality Verification

Automated testing is verified on every pull request via **GitHub Actions** ([ci.yml](.github/workflows/ci.yml)):

```bash
# Run API unit, validation, and concurrency test suites
cd api
npm test
```

Test coverage includes:
* **Bed State Machine Transitions:** Validates strict state transitions (`AVAILABLE` $\to$ `OCCUPIED` $\to$ `CLEANING` $\to$ `AVAILABLE`).
* **Patient Registration Validation:** Tests E.164 phone normalization and biological calendar date-of-birth constraints.
* **High-Concurrency Stress Testing:** Executes 20 simultaneous HTTP POST admissions against 5 physical beds to verify that exactly 5 succeed (HTTP 201) and exactly 15 are rejected (HTTP 409) with zero database corruption.
* **Frontend Production Build:** Built with Vite:
  ```bash
  cd web && npm run build
  ```

---

## License

This project was developed for academic evaluation under the Advanced Programming (AP) and Data Engineering / DBMS (DE) curriculum.
