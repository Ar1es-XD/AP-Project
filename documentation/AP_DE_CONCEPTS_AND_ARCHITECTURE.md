# MetroCare — Advanced Programming (AP) & Data Engineering (DE) Concepts, Architecture & System Workflow Guide

**Course:** Advanced Programming (AP) & Data Engineering / Database Management Systems (DE / DBMS)  
**Project:** MetroCare — Hospital Patient Queue, Bed Availability & Admission Management System  
**Repository:** [AP-Project](https://github.com/Ar1es-XD/AP-Project.git)  
**Production URLs:** [Web Application](https://metrocare-web.vercel.app) | [API Service](https://metrocare-api.vercel.app)  
**Authors & Work Distribution:**  
* **Person A:** Ishika (Beds, Inpatient Admissions, Housekeeping, Ward Analytics)
* **Person B:** Aarpan (OPD Queue, Triage, Doctor Sessions, Erlang-C Math Analytics)
* **Person C:** Chinmaya (Platform Infrastructure, Auth/RBAC, Patient Registry, Regional Optimization Analytics)

---

## Executive Overview & Academic Framework Alignment

MetroCare is an enterprise-grade hospital operations platform engineered to solve two critical healthcare bottlenecks: chaotic outpatient (OPD) queueing with unpredictable wait times, and race-condition-prone inpatient bed allocation during emergency admissions.

The system is constructed with a dual-backend architecture:
1. **Primary Operational API:** Express 5 on Node.js 20 LTS paired with Supabase PostgreSQL 16, delivering sub-millisecond transactional concurrency control, strict role-based access control (RBAC), and append-only audit logging.
2. **Specialized Mathematical Microservice:** FastAPI on Python 3.11, executing queueing theory simulations (Erlang-C), log-normal bed turnover calculations, and regional healthcare strain optimizations.
3. **Clinical Frontend:** React 18 single-page application (SPA) with Vite, Tailwind CSS, Lucide icons, and clinical safe-polling hooks.

This document serves as the master academic reference mapping every theoretical concept from the **Advanced Programming (AP)** and **Data Engineering / DBMS (DE)** curricula directly to its implementation within the codebase, followed by a subsystem reference and end-to-end system workflow.

---

# Part 1 — Advanced Programming (AP) Curriculum Mapping

```
                                  AP CURRICULUM ARCHITECTURE MAP
                                  
   +---------------------------------------------------------------------------------------+
   | Node.js Standard Library (`node:crypto`, `node:events`, `node:test`, `node:assert`)   |
   +-------------------------------------------+-------------------------------------------+
                                               |
                                               v
   +---------------------------------------------------------------------------------------+
   | 10-Stage Express 5 Middleware Pipeline ([app.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/app.js))                     |
   | Correlation ID -> Helmet -> CORS -> Rate Limiter -> Parsers -> Routes -> Error Handler|
   +-------------------------------------------+-------------------------------------------+
                                               |
                                               v
   +---------------------------------------------------------------------------------------+
   | Modular Routers & MVC + Service Architecture                                          |
   | [routes/](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes) -> [controllers/](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/controllers) (Zod Validation) -> [services/](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/services) (Domain Logic) -> [lib/db.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/lib/db.js) |
   +-------------------------------------------+-------------------------------------------+
                                               |
                        +----------------------+----------------------+
                        |                                             |
                        v                                             v
   +-----------------------------------------+   +-----------------------------------------+
   | React 18 Clinical Frontend              |   | Python FastAPI Analytics Microservice   |
   | React Router v6, Context, usePolling    |   | Erlang-C, HSI Engine, Constant-Time Auth|
   | [web/src/](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/web/src)                               |   | [analytics/](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/analytics)                             |
   +-----------------------------------------+   +-----------------------------------------+
```

---

### 1.1 Node.js Standard Library & Asynchronous Runtime

The backend relies heavily on the Node.js standard library rather than pulling external dependencies for foundational system primitives:

| Standard Library Module | Exact Code Reference | Architectural Responsibility & Implementation Mechanics |
| :--- | :--- | :--- |
| **`node:crypto`** | [app.js:23](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/app.js#L23)<br>[idempotency.js:16](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/middleware/idempotency.js#L16)<br>[patient.service.js:13](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/services/patient.service.js#L13) | **Cryptographic Guarantees:**<br>1. `crypto.randomUUID()` generates RFC-4122 compliant tracing IDs (`X-Request-Id`) across the HTTP pipeline.<br>2. `crypto.createHash('sha256')` hashes incoming request bodies `[method, url, body]` to guarantee idempotent referral replay without race conditions.<br>3. `crypto.randomBytes(3)` generates entropy for unique patient UHIDs (`UHID-YYYY-XXXXXX`). |
| **`node:events`** | [events.js:7-14](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/lib/events.js#L7-L14)<br>[queueEvents.js:1-35](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/lib/queueEvents.js#L1-L35) | **Domain Event-Driven Decoupling:**<br>Custom subclass `DomainEventBus extends EventEmitter` implements a singleton publish-subscribe bus (`eventBus`). Dispatches asynchronous side-effects (audit logging, telemetry, patient notifications) without blocking synchronous request/response HTTP handlers. Uses `setMaxListeners(50)` to prevent false memory leak warnings under high load. |
| **`node:test` & `node:assert/strict`** | [beds.test.js:1-31](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/tests/beds.test.js#L1-L31)<br>[patientValidation.test.js:1-50](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/tests/patientValidation.test.js#L1-L50)<br>[concurrency.test.js:4-6](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/tests/concurrency.test.js#L4-L6) | **Zero-Dependency Native Testing:**<br>Test suites run on Node's built-in test runner (`node:test`) and strict assertion library (`node:assert/strict`), avoiding bloated testing dependencies like Jest or Mocha while enabling fast execution during CI pipelines. |
| **Asynchronous Runtime & Concurrency** | [db.js:33-46](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/lib/db.js#L33-L46)<br>[concurrency.test.js:115-125](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/tests/concurrency.test.js#L115-L125) | **Non-Blocking Event Loop Orchestration:**<br>Leverages native `async/await` and `Promise.allSettled` to execute 20 parallel HTTP admissions against 5 physical beds to prove transactional atomicity under heavy load without blocking the single-threaded Node.js event loop. |

---

### 1.2 10-Stage Express 5 Middleware Pipeline

In [app.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/app.js), incoming HTTP requests traverse an explicit 10-stage middleware pipeline before reaching response serialization:

```
[Incoming Request]
        │
        ▼
[Stage 1: Correlation ID] ──────> Generates/validates UUID X-Request-Id
        │
        ▼
[Stage 2: Helmet Security] ─────> Injects 11 HTTP security headers (HSTS, CSP, etc.)
        │
        ▼
[Stage 3: CORS Validation] ─────> Multi-origin whitelist validation for Vercel/localhost
        │
        ▼
[Stage 4: Rate Limiting] ───────> express-rate-limit IP-based burst & DoS protection
        │
        ▼
[Stage 5: Body Parsers] ────────> express.json & urlencoded with strict 1mb caps
        │
        ▼
[Stage 6: Health Diagnostics] ──> GET /health (service name, ISO timestamp, uptime)
        │
        ▼
[Stage 7: Inpatient Routes] ────> /beds, /waitlist, /housekeeping, /admin (Person A)
        │
        ▼
[Stage 8: Core & Queue Routes] ─> /api/v1/queues, /api/v1 (auth, patients, city) (Person B & C)
        │
        ▼
[Stage 9: 404 Fallback] ────────> Catches unhandled routes, returns JSON Not_Found
        │
        ▼
[Stage 10: Central Error Handler]-> 4-arg (err, req, res, next) uniform error translation
        │
        ▼
[Outgoing JSON Response]
```

1. **Stage 1: Correlation ID & Request Tracing Middleware ([app.js:21-28](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/app.js#L21-L28))**  
   Extracts `X-Request-Id` or generates one via `crypto.randomUUID()`. Validates UUID format with Zod and attaches `req.id` and `req.auditId` for cross-service logging and database audit trail tracing. Echoes `X-Request-Id` in response headers.
2. **Stage 2: HTTP Security Headers ([app.js:30-31](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/app.js#L30-L31))**  
   Executes `helmet()` to set critical HTTP headers (`X-Content-Type-Options: nosniff`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-XSS-Protection`).
3. **Stage 3: Multi-Origin CORS Handling ([app.js:33-51](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/app.js#L33-L51))**  
   Dynamic origin validator parsing `WEB_ORIGIN`. Strips trailing slashes, permits local development (`http://localhost:5173`) and Vercel preview/production domains, and enables `credentials: true`.
4. **Stage 4: Global Rate Limiting ([app.js:53-54](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/app.js#L53-L54))**  
   Applies `apiLimiter` ([rate-limit.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/middleware/rate-limit.js)) restricting IP requests to 300 requests per 15 minutes to defend against DoS, with dedicated stricter limiters for authentication endpoints (`authLimiter`: 10 attempts per 15 minutes).
5. **Stage 5: Body Parsers with Strict Size Limits ([app.js:56-58](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/app.js#L56-L58))**  
   Mounts `express.json({ limit: '1mb' })` and `express.urlencoded({ extended: true, limit: '1mb' })` to mitigate payload flooding attacks.
6. **Stage 6: Health & Diagnostics Endpoint ([app.js:60-68](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/app.js#L60-L68))**  
   Provides `GET /health` returning service name, ISO timestamp, and `Math.floor(process.uptime())` for uptime monitoring and Vercel keep-alive checks.
7. **Stage 7: Inpatient & Bed Management Sub-Routers ([app.js:70-74](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/app.js#L70-L74))**  
   Mounts Person A's clinical operational endpoints: `/beds` ([beds.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/beds.js)), `/waitlist` ([waitlist.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/waitlist.js)), `/housekeeping` ([housekeeping.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/housekeeping.js)), and `/admin` ([admin.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/admin.js)).
8. **Stage 8: Core API v1 & Queue Sub-Routers ([app.js:76-78](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/app.js#L76-L78))**  
   Mounts Person B's OPD Queue engine (`/api/v1/queues` via [queue.routes.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/queue.routes.js)) and Person C's Platform routes (`/api/v1` via [routes/index.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/index.js) containing `/auth`, `/patients`, `/city`).
9. **Stage 9: 404 Catch-All Fallback ([app.js:80-88](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/app.js#L80-L88))**  
   Intercepts unmatched requests and responds with HTTP 404 and structured JSON: `{ error: { code: 'Not_Found', message: 'Cannot GET /unmatched' } }`.
10. **Stage 10: Centralized Error Handler ([app.js:90-91](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/app.js#L90-L91) & [error.js:9-82](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/middleware/error.js#L9-L82))**  
    A 4-argument Express error handler `(err, req, res, next)`. Transforms Zod errors, custom `AppError` subclasses, and PostgreSQL error codes (`23505`, `23503`, `23514`) into uniform JSON envelopes while sanitizing unhandled internal server exceptions.

---

### 1.3 Modular Routers, Validation & MVC + Service Pattern

The codebase adheres strictly to the **Model-View-Controller (MVC) + Service Layer Architecture**, separating HTTP transport from business logic and database persistence:

```
[HTTP Request]
       │
       ▼
[Router Layer] ──────> Route definitions, parameter binding, middleware attachment
       │
       ▼
[Controller Layer] ──> Input parsing, Zod schema validation, response formatting
       │
       ▼
[Service Layer] ─────> Pure business rules, transactions (withTransaction), events
       │
       ▼
[Persistence Layer] ─> PostgreSQL 16 via pg.Pool, parameterized SQL, row locking
```

#### 1. Express Router Modularization
Every feature domain is encapsulated in an `Express.Router()` instance:
- `apiV1Router` ([routes/index.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/index.js)) aggregates sub-routers using prefix routing:
  - `/auth` -> [auth.routes.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/auth.routes.js)
  - `/patients` -> [patient.routes.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/patient.routes.js)
  - `/city` -> [city.routes.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/city.routes.js)
- Standalone clinical routers manage operational lifecycles: [beds.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/beds.js), [waitlist.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/waitlist.js), [housekeeping.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/housekeeping.js), [queue.routes.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/queue.routes.js).

#### 2. Declarative Schema Validation with Zod
Controllers do not trust client input. Every payload is parsed and sanitized using strict Zod schemas:
- **Phone Number Preprocessing ([patient.controller.js:8-27](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/controllers/patient.controller.js#L8-L27)):**
  ```javascript
  const normalizedPhoneSchema = z.preprocess((val) => {
    if (typeof val !== 'string') return val;
    const trimmed = val.trim();
    if (!trimmed) return undefined;
    const digitsOnly = trimmed.replace(/\D/g, '');
    if (trimmed.startsWith('+')) return `+${digitsOnly}`;
    if (digitsOnly.length === 10) return `+91${digitsOnly}`;
    return `+${digitsOnly}`;
  }, z.string().regex(/^\+[1-9]\d{7,14}$/, 'Must be a valid phone number in E.164 format').optional());
  ```
- **Calendar & Biological Date of Birth Validation ([patient.controller.js:29-51](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/controllers/patient.controller.js#L29-L51)):**
  Verifies date format `YYYY-MM-DD`, ensures day/month/year parts construct an exact valid calendar date (rejecting `2005-02-31`), and enforces that birth dates are non-future.

#### 3. Controller vs Service Separation
- **Controllers ([controllers/patient.controller.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/controllers/patient.controller.js)):** Extract user identity from JWT (`req.user`), parse bodies with Zod, invoke the service, emit domain events (`emitDomainEvent`), and serialize responses.
- **Services ([services/patient.service.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/services/patient.service.js)):** Implement core business logic, maintain tenant isolation (`hospital_id`), acquire locks, query database views, and format domain models.

#### 4. Object-Oriented Custom Error Hierarchy
In [errors.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/lib/errors.js), an inheritance tree rooted at `AppError extends Error` enables semantic error propagation:
- `BadRequestError` (400)
- `UnauthorizedError` (401)
- `ForbiddenError` (403)
- `NotFoundError` (404)
- `ConflictError` (409)
- `LockedError` (423)
- `DatabaseError` (500)
- `ServiceUnavailableError` (503)

Every subclass automatically binds its HTTP status code, error code token, and optional detail dictionary, caught cleanly by Stage 10 error middleware.

---

### 1.4 Frontend Architecture & UI Engineering

The frontend application in [web/src/](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/web/src) demonstrates production-grade React patterns:

```
[React 18 App Root]
       │
       ▼
[Providers Tree] ──────> BrowserRouter -> AuthProvider -> SyncProvider -> ToastProvider
       │
       ▼
[Route Guards] ────────> RequireAuth (JWT Check) -> RequireRole (RBAC RBAC Authorization)
       │
       ▼
[AppShell Layout] ─────> Responsive Sidebar, Breadcrumbs, Tenant Switcher, Live Sync Indicator
       │
       ▼
[Clinical Pages] ──────> BedsPage, PatientsPage, WaitlistPage, HousekeepingPage, CityPage
       │
       ▼
[Custom Hooks & Lib] ──> usePolling (stale cache retention), apiClient (auto token/error format)
```

1. **Declarative Routing & RBAC Route Guarding ([App.jsx:35-85](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/web/src/App.jsx#L35-L85)):**  
   React Router v6 declarative routing using compound guard wrappers:
   - `<RequireAuth>` verifies user authentication, redirecting unauthenticated sessions to `/login`.
   - `<RequireRole allowedRoles={['BED_MANAGER', 'NURSE', 'HOSPITAL_ADMIN']}>` restricts access to operational views, preventing privilege escalation at the client routing boundary.
2. **Context-Driven Global State Management:**  
   - [AuthContext.jsx](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/web/src/context/AuthContext.jsx): Tracks active user, JWT token, tenant hospital ID, and role matrix. Handles token refresh, login, and coordinated logout.
   - [ToastContext.jsx](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/web/src/context/ToastContext.jsx): Provides imperative toast notifications (`toast.success()`, `toast.error()`).
3. **Clinical Safe-Polling Pattern ([usePolling.js:8-55](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/web/src/hooks/usePolling.js#L8-L55)):**  
   Prevents screen blanking or layout thrashing during transient network drops. Caches previous data, sets `isStale = true`, records `lastUpdated` timestamp, and stabilizes interval fetches with `useRef`.
4. **Centralized API Client ([apiClient.js:3-70](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/web/src/lib/apiClient.js#L3-L70)):**  
   Uniform fetch wrapper injecting `Authorization: Bearer <token>`, handling JSON stringification, normalizing Zod error arrays into readable strings, intercepting HTTP 401 to trigger global logout events, and detecting idempotent cache hits (`_idempotentReplay`).

---

### 1.5 Microservice Boundary & Dual-Backend Analytics

The system integrates a specialized Python analytics service ([analytics/](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/analytics)) with the Node.js API:

```
[Node.js Express API]  ────────── (HTTP + X-Internal-Secret) ──────────>  [FastAPI Analytics]
(Bed Allocations, Referrals)                                               (Erlang-C, HSI Engine)
       │                                                                            │
       │ (On Timeout / 503 Fallback)                                                │
       ▼                                                                            ▼
[JavaScript Math Fallback] <──────────────── (Parity Guarantee) ────────────────────+
(Local ALOS & HSI Calculation)
```

1. **FastAPI Microservice Engine ([main.py:1-40](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/analytics/main.py#L1-L40)):**  
   Implements asynchronous high-performance mathematical endpoints using Pydantic schema validation.
2. **Constant-Time Secret Guard ([main.py:18-35](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/analytics/main.py#L18-L35)):**  
   Secures internal service-to-service communication via `secrets.compare_digest` on header `X-Internal-Secret` or `X-Analytics-Secret`, eliminating timing side-channel attacks.
3. **Queueing Theory — Erlang-C Wait-Time Estimation ([main.py:41-56](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/analytics/main.py#L41-L56)):**  
   Models multi-server M/M/c queueing systems based on active doctor sessions ($c$), patient arrival rate ($\lambda$), and consultation rate ($\mu$) to return expected wait times and utilization ($ho = \lambda / (c \cdot \mu)$).
4. **Inpatient Bed Analytics — Log-Normal ALOS ([bed_analytics.py:1-60](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/analytics/core/bed_analytics.py#L1-L60)):**  
   Models inpatient length-of-stay distributions using log-normal probability density functions:
   $$f(t; \mu, \sigma) = rac{1}{t \sigma \sqrt{2\pi}} \exp\left(-rac{(\ln t - \mu)^2}{2\sigma^2}ight)$$
   Computes Average Length of Stay (ALOS), turnover rate, and bed exhaustion velocity.
5. **Regional Healthcare Strain Index (HSI) ([city_analytics.py:1-50](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/analytics/core/city_analytics.py#L1-L50)):**  
   Calculates composite multi-facility strain using weighted ICU, OPD, and General Ward saturation:
   $$	ext{HSI} = w_{	ext{icu}} \left(rac{	ext{ICU}_{	ext{occ}}}{	ext{ICU}_{	ext{tot}}}ight) + w_{	ext{opd}} \min(1, ho_{	ext{opd}}) + w_{	ext{ward}} \left(rac{	ext{Ward}_{	ext{occ}}}{	ext{Ward}_{	ext{tot}}}ight)$$
   Selects optimal referral destinations via distance-decayed capacity scoring:
   $$	ext{Score}_j = rac{C_{	ext{free}, j}}{1 + lpha \cdot D_{ij}}$$
6. **Dual-Backend Fallback Parity:**  
   If the Python service is unreachable, [analytics.client.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/services/analytics.client.js) seamlessly falls back to identical in-process JavaScript algorithms, guaranteeing high availability.

---

# Part 2 — Data Engineering & DBMS (DE) Curriculum Mapping

```
                                  DE / DBMS ARCHITECTURE MAP
                                  
   +---------------------------------------------------------------------------------------+
   | Relational Entity Hierarchy (1NF -> 2NF -> 3NF -> BCNF)                               |
   | City (1) ──> Hospital (N) ──> Ward (N) ──> Bed (N) ──> Bed Assignment (M:N)          |
   | Database Migrations: [db/migrations/](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations)                                    |
   +-------------------------------------------+-------------------------------------------+
                                               |
                                               v
   +---------------------------------------------------------------------------------------+
   | Relational Integrity Constraints & ENUM Types                                         |
   | UUIDv4 PKs, Composite FKs (Tenant Isolation), CHECK Clauses, PL/pgSQL Triggers        |
   +-------------------------------------------+-------------------------------------------+
                                               |
                                               v
   +---------------------------------------------------------------------------------------+
   | Advanced Indexing Architecture                                                        |
   | B-Tree Indexing + Partial Filtered Unique Indexes (Active Invariants)                |
   | [002_ward_bed_assignment.sql](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/002_ward_bed_assignment.sql) | [005_admission.sql](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/005_admission.sql)           |
   +-------------------------------------------+-------------------------------------------+
                                               |
                                               v
   +---------------------------------------------------------------------------------------+
   | ACID Concurrency Control Engine                                                       |
   | withTransaction (BEGIN/COMMIT/ROLLBACK) + Pessimistic Row Locks (FOR UPDATE SKIP      |
   | LOCKED) + Optimistic row_version + Transactional Advisory Locks                       |
   +-------------------------------------------+-------------------------------------------+
                                               |
                                               v
   +---------------------------------------------------------------------------------------+
   | Advanced SQL & Analytical Query Pipelines                                             |
   | Multi-CTE Views (v_hospital_capacity), FILTER Aggregates, WITH RECURSIVE Cycle Guards |
   +---------------------------------------------------------------------------------------+
```

---

### 2.1 Relational Normalization Analysis (1NF through BCNF)

The MetroCare schema across migrations `001` through `007` satisfies **Boyce-Codd Normal Form (BCNF)** across all entities:

```
[City]
  │ (1:N)
  ▼
[Hospital] ──(M:N via User_Hospital_Role)── [App_User]
  │ (1:N)                                         ▲
  ├───> [Department]                              │ (Actor FK)
  │       │ (1:N)                                 │
  │       ▼                                       │
  │     [OPD_Queue] ──> [Queue_Entry] ────────────┤
  │                                               │
  ├───> [Ward]                                    │
  │       │ (1:N)                                 │
  │       ▼                                       │
  │     [Bed] ────────> [Bed_Assignment] ─────────┤
  │       │                   │                   │
  │       │                   ▼                   │
  │       +───────────> [Admission] ──────────────┤
  │                           │                   │
  │                           ▼                   │
  +───────────────────> [Patient] ────────────────┤
                              │                   │
                              ▼                   │
                        [Audit_Log] ──────────────+
```

| Normal Form | Formal Database Theoretical Requirement | How MetroCare Enforces the Normal Form | Code & Schema Proof |
| :--- | :--- | :--- | :--- |
| **1NF** (First Normal Form) | 1. All attributes are atomic (no arrays/repeating groups).<br>2. Unique surrogate primary key identifies every tuple.<br>3. Order of rows/columns is irrelevant. | 1. Demographics, timestamps, and clinical statuses occupy atomic scalar columns.<br>2. Every table enforces a UUID primary key default `gen_random_uuid()`.<br>3. JSON columns (`before`, `after` in `audit_log`) are used strictly for immutable audit snapshots, not operational relational joins. | [001_identity_core.sql:5-18](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/001_identity_core.sql#L5-L18)<br>[002_ward_bed_assignment.sql:26-40](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/002_ward_bed_assignment.sql#L26-L40) |
| **2NF** (Second Normal Form) | 1. Satisfies 1NF.<br>2. No partial functional dependency: every non-prime attribute is fully functionally dependent on the whole candidate key. | 1. Junction tables with composite candidate keys (`user_hospital_role` on `(user_id, hospital_id, role)`) contain only role metadata fully dependent on the composite key.<br>2. Bed assignments separate mutable assignment history (`bed_assignment`) from invariant bed definitions (`bed`). | [001_identity_core.sql:43-52](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/001_identity_core.sql#L43-L52)<br>[002_ward_bed_assignment.sql:43-56](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/002_ward_bed_assignment.sql#L43-L56) |
| **3NF** (Third Normal Form) | 1. Satisfies 2NF.<br>2. No transitive functional dependencies ($X 	o Y$ and $Y 	o Z$ where $Z$ is non-prime). | 1. Ward metadata (`floor`, `ward_type`) lives in `ward`. `bed` references `ward_id` rather than duplicating ward properties in `bed`.<br>2. Hospital city data lives in `city`; `hospital` references `city_id`. Hospital records do not duplicate city attributes. | [001_identity_core.sql:12-21](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/001_identity_core.sql#L12-L21)<br>[002_ward_bed_assignment.sql:14-23](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/002_ward_bed_assignment.sql#L14-L23) |
| **BCNF** (Boyce-Codd Normal Form) | For every non-trivial functional dependency $X 	o Y$, $X$ must be a superkey. | All functional determinants in every table are candidate superkeys. No table contains multi-attribute candidate keys with overlapping dependencies on non-superkeys. | Verified across all tables in migrations `001` through `007`. |

---

### 2.2 Relational Integrity, Key Architectures & Constraints

Database integrity is enforced at the PostgreSQL engine level, ensuring data safety regardless of caller behavior:

1. **Surrogate UUID Primary Keys:**  
   Every table uses `uuid PRIMARY KEY DEFAULT gen_random_uuid()`, avoiding auto-incrementing integer enumeration attacks.
2. **Tenant Isolation via Composite Foreign Keys:**  
   In multi-tenant hospital databases, referencing child rows to parent rows in another hospital is a major vulnerability. MetroCare prevents this using composite unique constraints and foreign keys:
   - [002_ward_bed_assignment.sql:39](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/002_ward_bed_assignment.sql#L39): `CONSTRAINT bed_hospital_matches_ward FOREIGN KEY (ward_id, hospital_id) REFERENCES ward (ward_id, hospital_id)` ensures a bed cannot point to a ward in a different hospital.
   - [005_admission.sql:19-23](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/005_admission.sql#L19-L23): `CONSTRAINT admission_patient_matches_hospital FOREIGN KEY (patient_id, hospital_id) REFERENCES patient(patient_id, hospital_id)` guarantees admissions can only link patients registered within that specific facility.
   - [008_waitlist_composite_fk.sql:1-12](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/008_waitlist_composite_fk.sql#L1-L12): `CONSTRAINT waitlist_patient_matches_hospital FOREIGN KEY (patient_id, hospital_id) REFERENCES patient(patient_id, hospital_id)`.
3. **Custom PostgreSQL ENUM Types:**  
   Restricts column domains to valid state machine tokens:
   - `bed_status`: `'AVAILABLE'`, `'RESERVED'`, `'OCCUPIED'`, `'CLEANING'`, `'MAINTENANCE'`, `'OUT_OF_SERVICE'` ([002:4-11](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/002_ward_bed_assignment.sql#L4-L11))
   - `user_role`: `'HOSPITAL_ADMIN'`, `'DOCTOR'`, `'NURSE'`, `'FRONT_DESK'`, `'BED_MANAGER'`, `'REGIONAL_DIRECTOR'` ([001:23-31](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/001_identity_core.sql#L23-L31))
   - `queue_status`, `queue_entry_status`, `queue_priority` ([003:4-22](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/003_queue_core.sql#L4-L22))
4. **Domain CHECK Constraints:**  
   - Temporal sanity: `CHECK (released_at IS NULL OR released_at >= assigned_at)` ([002:50-51](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/002_ward_bed_assignment.sql#L50-L51))
   - Referral rules: `CHECK (origin_hospital_id <> destination_hospital_id)` and `CHECK (expires_at > created_at)` ([006:21-24](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/006_city_referral_and_capacity.sql#L21-L24))
5. **Automated PL/pgSQL Triggers:**  
   [002_ward_bed_assignment.sql:85-92](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/002_ward_bed_assignment.sql#L85-L92) creates trigger function `set_updated_at()` and executes `CREATE TRIGGER bed_set_updated_at BEFORE UPDATE ON bed FOR EACH ROW EXECUTE FUNCTION set_updated_at()` to ensure tamper-proof timestamp management.

---

### 2.3 Indexing Strategies & Partial Unique Indexes

To balance high-frequency write throughput with sub-millisecond query response times, MetroCare employs targeted indexing:

```
                                    INDEX ARCHITECTURE
                                    
   +------------------------------------+    +------------------------------------+
   | High-Cardinality B-Tree Indexes    |    | Filtered Partial Unique Indexes    |
   | - idx_admission_hospital_status    |    | - bed_assignment_one_active_per_bed|
   | - idx_referral_origin              |    |   WHERE released_at IS NULL        |
   | - idx_referral_destination         |    | - idx_admission_one_active_patient |
   | - idx_patient_hospital_created     |    |   WHERE status = 'ACTIVE'          |
   | Fast lookups on foreign keys & FKs |    | Engine-enforced state invariants   |
   +------------------------------------+    +------------------------------------+
```

1. **Filtered Partial Unique Indexes (State Invariants):**  
   Standard unique constraints apply to all rows in a table. PostgreSQL partial unique indexes apply uniqueness *only* to a subset of rows matching a `WHERE` predicate:
   - **Single Active Bed Assignment ([002_ward_bed_assignment.sql:59-61](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/002_ward_bed_assignment.sql#L59-L61)):**
     ```sql
     CREATE UNIQUE INDEX bed_assignment_one_active_per_bed
       ON bed_assignment (bed_id)
       WHERE released_at IS NULL;
     ```
     *Benefit:* Allows hundreds of historical bed assignments for `bed_id`, but physically prevents more than one *active* (unreleased) occupant in the same bed.
   - **Single Active Inpatient Admission ([005_admission.sql:26-28](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/005_admission.sql#L26-L28)):**
     ```sql
     CREATE UNIQUE INDEX idx_admission_one_active_per_patient
       ON admission (patient_id)
       WHERE (status = 'ACTIVE');
     ```
     *Benefit:* Prevents a patient from being simultaneously admitted to multiple beds or hospitals.
   - **Pending Referral Index ([006_city_referral_and_capacity.sql:30](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/006_city_referral_and_capacity.sql#L30)):**
     ```sql
     CREATE INDEX idx_referral_expires_at ON referral (expires_at) WHERE status = 'PENDING';
     ```
     *Benefit:* Indexes only active pending referrals for fast sweeper sweeps without scanning millions of historical records.
2. **Composite B-Tree Indexes:**  
   Indexed on `(hospital_id, status)` across `admission`, `bed`, `opd_queue`, and `referral` to support index-only scans during dashboard loads.

---

### 2.4 ACID Transactions & Multi-Layer Concurrency Control

MetroCare prevents race conditions across high-concurrency clinical workflows using a multi-layered concurrency defense:

```
                               CONCURRENCY DEFENSE IN DEPTH
                               
   Layer 1: Advisory Locks ──────> pg_try_advisory_xact_lock (Prevents duplicate referral races)
                                   pg_advisory_xact_lock (Serializes patient de-duplication)
                                            │
                                            ▼
   Layer 2: Pessimistic Row Lock ─> SELECT ... FOR UPDATE SKIP LOCKED
                                   (Serializes bed selection, skips already-locked rows)
                                            │
                                            ▼
   Layer 3: Optimistic Versioning > row_version = row_version + 1
                                   (Detects mid-air state collisions)
                                            │
                                            ▼
   Layer 4: State Machine Guard ──> canTransition(current, next)
                                   (Validates allowable clinical transitions)
                                            │
                                            ▼
   Layer 5: Atomic Transaction ───> withTransaction (BEGIN ... COMMIT ... ROLLBACK)
```

#### 1. Atomic Transaction Execution
[db.js:33-46](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/lib/db.js#L33-L46) defines `withTransaction(fn)`:
```javascript
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
```
Guarantees **Atomicity** (all operations succeed or all roll back), **Consistency** (foreign keys and check constraints are evaluated before commit), and **Isolation** (uncommitted changes are invisible to concurrent sessions under Read Committed isolation).

#### 2. Pessimistic Row Locking with `SKIP LOCKED`
In [beds.js:88-94](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/beds.js#L88-L94):
```sql
SELECT bed_id, status, row_version
FROM bed
WHERE bed_id = $1 AND hospital_id = $2
FOR UPDATE SKIP LOCKED;
```
If two nurses attempt to allocate Bed-101 simultaneously, the first transaction acquires an exclusive row lock. The second transaction hits `SKIP LOCKED`, immediately skips the locked bed, and returns a 409 conflict rather than deadlocking or corrupting bed occupancy.

#### 3. Optimistic Concurrency Control (`row_version`)
The `bed` table maintains a `row_version integer NOT NULL DEFAULT 1` ([002_ward_bed_assignment.sql:33](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/002_ward_bed_assignment.sql#L33)). Updates increment the version:
```sql
UPDATE bed SET status = 'OCCUPIED', row_version = row_version + 1 WHERE bed_id = $1;
```
Provides mid-air collision detection when reading bed status before initiating a transaction.

#### 4. PostgreSQL Advisory Locks
- **Patient De-duplication Serialization ([patient.service.js:220](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/services/patient.service.js#L220)):**  
  `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))` on `'merge:' + hospitalId.toLowerCase()` serializes patient merge operations across a hospital to eliminate race conditions.
- **Concurrent Idempotent Referral Protection ([idempotency.js:21-23](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/middleware/idempotency.js#L21-L23)):**  
  `SELECT pg_try_advisory_xact_lock(hashtextextended($1, 0)) AS acquired` on `[key, userId, hospitalId]`. If two identical requests arrive simultaneously, the second fails to acquire the lock and immediately returns HTTP 409 `Concurrent_Request`.

---

### 2.5 Advanced SQL Query Engineering

#### 1. Multi-CTE Analytical View (`v_hospital_capacity`)
In [006_city_referral_and_capacity.sql:33-98](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/006_city_referral_and_capacity.sql#L33-L98), three independent Common Table Expressions (CTEs) compute real-time operational metrics:
```sql
CREATE OR REPLACE VIEW v_hospital_capacity AS
WITH bed_metrics AS (
  SELECT
    h.hospital_id,
    COUNT(b.bed_id)::int AS total_beds,
    COUNT(b.bed_id) FILTER (WHERE b.status = 'AVAILABLE')::int AS available_beds,
    COUNT(b.bed_id) FILTER (WHERE b.status = 'OCCUPIED')::int AS occupied_beds,
    COUNT(b.bed_id) FILTER (WHERE UPPER(w.ward_type) LIKE '%ICU%')::int AS icu_total_beds,
    COUNT(b.bed_id) FILTER (WHERE UPPER(w.ward_type) LIKE '%ICU%' AND b.status = 'AVAILABLE')::int AS icu_available_beds
  FROM hospital h
  LEFT JOIN ward w ON w.hospital_id = h.hospital_id
  LEFT JOIN bed b ON b.ward_id = w.ward_id
  GROUP BY h.hospital_id
),
queue_metrics AS (
  SELECT h.hospital_id, COUNT(qe.entry_id) FILTER (WHERE qe.status = 'WAITING')::int AS active_queue_count
  FROM hospital h
  LEFT JOIN opd_queue q ON q.hospital_id = h.hospital_id AND q.queue_date = CURRENT_DATE AND q.status = 'OPEN'
  LEFT JOIN queue_entry qe ON qe.queue_id = q.queue_id
  GROUP BY h.hospital_id
),
doctor_metrics AS (
  SELECT h.hospital_id, COUNT(ds.session_id) FILTER (WHERE ds.status = 'ACTIVE')::int AS live_doctors_count
  FROM hospital h
  LEFT JOIN doctor_session ds ON ds.hospital_id = h.hospital_id
  GROUP BY h.hospital_id
)
SELECT
  h.hospital_id, h.name AS hospital_name, h.hospital_type, c.city_id, c.name AS city_name,
  COALESCE(bm.total_beds, 0) AS total_beds,
  COALESCE(bm.available_beds, 0) AS available_beds,
  CASE
    WHEN COALESCE(bm.total_beds, 0) > 0 THEN ROUND((bm.occupied_beds::numeric / bm.total_beds::numeric), 4)
    ELSE 0.0000
  END AS bed_occupancy_rate,
  COALESCE(qm.active_queue_count, 0) AS active_queue_count,
  COALESCE(dm.live_doctors_count, 0) AS live_doctors_count,
  NOW() AS aggregated_at
FROM hospital h
JOIN city c ON c.city_id = h.city_id
LEFT JOIN bed_metrics bm ON bm.hospital_id = h.hospital_id
LEFT JOIN queue_metrics qm ON qm.hospital_id = h.hospital_id
LEFT JOIN doctor_metrics dm ON dm.hospital_id = h.hospital_id;
```
*Key Data Engineering Highlights:*
- **`FILTER (WHERE ...)` Aggregations:** Evaluates conditional sums in a single scan over `bed` and `queue_entry` without multiple subqueries.
- **Division-by-Zero Protection:** Wrapped in `CASE WHEN ... > 0` and `COALESCE` to prevent mathematical runtime exceptions on newly initialized hospitals.
- **Zero-PHI Compliance:** Strips all Protected Health Information (patient names, medical records), producing an aggregated dataset safe for regional directors and city health monitors.

#### 2. Single Round-Trip Windowed Pagination (`searchPatients`)
In [patient.service.js:158-170](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/services/patient.service.js#L158-L170):
```sql
WITH matches AS (
  SELECT p.patient_id, p.hospital_id, p.uhid, p.full_name, p.date_of_birth, p.sex, p.phone_e164, p.created_at
  FROM patient p
  WHERE p.hospital_id = $1 AND p.merged_into IS NULL
), page AS (
  SELECT * FROM matches ORDER BY created_at DESC, patient_id
  LIMIT $2 OFFSET $3
)
SELECT page.*, counts.total_matches
FROM (SELECT count(*) AS total_matches FROM matches) counts
LEFT JOIN page ON true
ORDER BY page.created_at DESC, page.patient_id;
```
*Benefit:* Returns the paginated slice *and* the exact total count of matching records in a single database round-trip, eliminating the traditional $2	imes$ query overhead (`SELECT ...` followed by `SELECT count(*)`).

#### 3. Graph Cycle Prevention via `WITH RECURSIVE` (`mergePatients`)
In [patient.service.js:233-238](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/services/patient.service.js#L233-L238):
```sql
WITH RECURSIVE chain AS (
  SELECT patient_id, merged_into FROM patient WHERE patient_id = $1
  UNION
  SELECT p.patient_id, p.merged_into
  FROM patient p
  JOIN chain c ON p.patient_id = c.merged_into
)
SELECT 1 FROM chain WHERE patient_id = $2;
```
*Benefit:* Traverses the directed acyclic graph (DAG) of merged patient records recursively. If patient $B$ is merged into $A$, and a user attempts to merge $A$ into $B$, this query detects the cycle and throws HTTP 409 `Cyclic merge detected`, preserving relational graph integrity.

---

# Part 3 — Core Code Structure Breakdown (Location & Mechanics)

This section details where each subsystem lives, its exact entry symbols, request/data flow, and built-in edge-case protections.

---

### 3.1 Authentication, Lockout & Revocation Subsystem

```
[Login Form] ──> POST /api/v1/auth/login ──> authLimiter (10/15m)
                      │
                      ▼
             [auth.controller.js] ────────> loginSchema.parse(body)
                      │
                      ▼
              [auth.service.js] ──────────> Timing-Safe Argon2id Verification
                      │
        +-------------+-------------+
        │ (Success)                 │ (5 Consecutive Failures)
        ▼                           ▼
[Issue 15m JWT]             [Set locked_until = now + 15m]
[Reset failed_logins = 0]   [Return HTTP 423 Account_Locked]
[token_version Bound]       [Log Audit Event]
```

- **File Locations:**
  - Route: [api/src/routes/auth.routes.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/auth.routes.js)
  - Controller: [api/src/controllers/auth.controller.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/controllers/auth.controller.js)
  - Service: [api/src/services/auth.service.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/services/auth.service.js)
  - Middleware: [api/src/middleware/auth.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/middleware/auth.js)
- **Primary Entry Symbols:**
  - `authenticateUser({ email, password, ipAddress })`
  - `authGuard(req, res, next)`
  - `requireRole(...allowedRoles)`
  - `requireHospital(req, res, next)`
- **Request & Data Path:**
  1. Client sends `POST /api/v1/auth/login` with email and password.
  2. Rate limiter `authLimiter` validates client IP burst window.
  3. `loginSchema` validates email format and password presence.
  4. `authenticateUser` queries `app_user`. If the account does not exist or is inactive, it performs a dummy Argon2id hash verification against a constant string to prevent timing side-channel attacks for username harvesting.
  5. If `locked_until` is in the future, returns HTTP 423 `Account_Locked` with remaining lockout minutes.
  6. Validates password via `argon2.verify()`. On failure, increments `failed_logins`. If $\ge 5$, sets `locked_until = now() + 15 	ext{ minutes}` and writes an audit event.
  7. On success, resets `failed_logins = 0`, fetches user hospital roles, signs a 15-minute JWT embedding `userId`, `hospitalId`, `role`, and `token_version`.
- **Edge-Case Protections:**
  - **Token Revocation:** `authGuard` verifies `token_version` in the JWT against `app_user.token_version`. Password changes or administrator revocations immediately invalidate all existing active JWTs before natural expiry.

---

### 3.2 Inpatient Bed Board & Concurrency Subsystem

```
[Bed Grid UI] ──> POST /beds/:bedId/admit ──> authGuard + requireRole
                      │
                      ▼
              [beds.js Route] ────────────> withTransaction(client)
                      │
                      ├──> Lock Bed: SELECT FOR UPDATE SKIP LOCKED
                      ├──> Verify Patient & Active Inpatient Check
                      ├──> State Machine: canTransition(bed.status, 'OCCUPIED')
                      ├──> UPDATE bed: status='OCCUPIED', row_version++
                      ├──> INSERT admission & INSERT bed_assignment
                      ├──> UPDATE waitlist: status='ADMITTED'
                      └──> writeAudit(client, ...)
```

- **File Locations:**
  - Route: [api/src/routes/beds.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/beds.js)
  - State Machine: [api/src/lib/bedStateMachine.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/lib/bedStateMachine.js)
  - UI View: [web/src/pages/BedsPage.jsx](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/web/src/pages/BedsPage.jsx)
- **Primary Entry Symbols:**
  - `canTransition(currentStatus, nextStatus)`
  - `POST /beds/:bedId/admit`
  - `POST /beds/:bedId/discharge`
  - `POST /beds/:bedId/transfer`
- **Request & Data Path:**
  1. Nurse selects an available bed in `BedsPage` and submits admission with `patientId`.
  2. Router opens a database transaction via `withTransaction(client)`.
  3. Verifies patient exists in this hospital and is not merged into another record.
  4. Checks `SELECT 1 FROM admission WHERE patient_id = $1 AND status = 'ACTIVE'`. If active, throws 409 conflict.
  5. Executes `SELECT bed_id, status, row_version FROM bed ... FOR UPDATE SKIP LOCKED`. If row locked or unavailable, throws 409 conflict.
  6. Evaluates `canTransition(bed.status, 'OCCUPIED')` via [bedStateMachine.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/lib/bedStateMachine.js).
  7. Updates `bed` status to `OCCUPIED`, increments `row_version`, creates row in `admission`, creates row in `bed_assignment`, marks matching waitlist entries as `ADMITTED`, and writes to `audit_log`.
- **Edge-Case Protections:**
  - **Discharge State Transition:** Discharging a patient does *not* set the bed to `AVAILABLE`. It transitions the bed to `CLEANING` and generates a `housekeeping_task`, preventing new patients from being placed in unsanitized beds.

---

### 3.3 Patient Registry & Duplicate Prevention Subsystem

```
[Patient Form] ──> POST /api/v1/patients ──> authGuard
                         │
                         ▼
             [patient.controller.js] ─────> registerPatientSchema.parse()
                         │                  (Phone E.164 & DOB Calendar Validation)
                         ▼
              [patient.service.js] ───────> withTransaction(client)
                         │
                         ├──> Advisory Lock: pg_advisory_xact_lock(phone)
                         ├──> Duplicate Phone & Name Collision Verification
                         ├──> Generate Secure UHID: UHID-YYYY-XXXXXX
                         ├──> INSERT patient
                         └──> emitDomainEvent(PATIENT_REGISTERED)
```

- **File Locations:**
  - Route: [api/src/routes/patient.routes.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/patient.routes.js)
  - Controller: [api/src/controllers/patient.controller.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/controllers/patient.controller.js)
  - Service: [api/src/services/patient.service.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/services/patient.service.js)
  - UI View: [web/src/pages/PatientsPage.jsx](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/web/src/pages/PatientsPage.jsx)
- **Primary Entry Symbols:**
  - `registerPatient({ hospitalId, fullName, dateOfBirth, sex, phoneE164, ... })`
  - `searchPatients({ hospitalId, query, limit, offset })`
  - `mergePatients({ sourcePatientId, targetPatientId, hospitalId, actorId })`
- **Request & Data Path:**
  1. Front desk enters patient details.
  2. `registerPatientSchema` normalizes phone numbers (stripping formatting, ensuring country code prefix) and validates non-future dates.
  3. `registerPatient` acquires a transactional advisory lock on the phone number hash to prevent concurrent duplicate registration races.
  4. Generates unique UHID using `crypto.randomBytes(3)`: `UHID-YYYY-XXXXXX`.
  5. Inserts into `patient` with strict tenant scope (`hospital_id`).
  6. Emits `DOMAIN_EVENTS.PATIENT_REGISTERED` for downstream logging.
- **Edge-Case Protections:**
  - **Acyclic Record Merging:** `mergePatients` runs a recursive CTE graph check to guarantee a record cannot be merged into a target that has already been merged into the source.

---

### 3.4 Regional Strain & Idempotent Referral Subsystem

```
[City Dashboard] ──> POST /api/v1/city/referrals ──> idempotencyGuard()
                           │
                           ├──> Validates UUID Idempotency-Key
                           ├──> Hashes [method, url, body] via SHA-256
                           ├──> Tries Advisory Lock: pg_try_advisory_xact_lock
                           │
                           ▼
                  [runIdempotently] ───────────────> Cache Hit in referral_replay?
                           │                         ├──> Yes: Return Cached Response
                           │                         └──> No: Execute Referral Dispatch
                           ▼
                  [city.service.js] ───────────────> dispatchReferral(client)
                           │                         ├──> Verify Beds & Hospital IDs
                           │                         ├──> INSERT referral
                           │                         └──> Update referral_replay
```

- **File Locations:**
  - Route: [api/src/routes/city.routes.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/city.routes.js)
  - Middleware: [api/src/middleware/idempotency.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/middleware/idempotency.js)
  - Service: [api/src/services/city.service.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/services/city.service.js)
  - Analytics: [analytics/core/city_analytics.py](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/analytics/core/city_analytics.py)
  - UI View: [web/src/pages/CityPage.jsx](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/web/src/pages/CityPage.jsx)
- **Primary Entry Symbols:**
  - `idempotencyGuard()`
  - `dispatchReferral({ originHospitalId, destinationHospitalId, patientId, ... })`
  - `calculate_healthcare_strain_index(...)`
- **Request & Data Path:**
  1. Clinician dispatches patient referral to another hospital with high available capacity.
  2. `idempotencyGuard` inspects header `Idempotency-Key` (UUID). Computes SHA-256 hash of payload.
  3. Acquires advisory lock via `pg_try_advisory_xact_lock`. If another request is currently processing with that key, returns 409 `Concurrent_Request`.
  4. Checks `referral_replay`. If present and hash matches, returns cached response with `{ replay: true }`. If payload changed, throws 422 `Idempotency_Mismatch`.
  5. Calls `dispatchReferral`: checks origin $
eq$ destination, confirms patient is in origin hospital, creates referral record with default 24-hour expiration, and records response in `referral_replay`.
- **Edge-Case Protections:**
  - **Network Disconnect Replay:** If a client disconnects while a referral is created, re-sending the same request with the identical key re-reads the committed referral from `referral_replay` without creating duplicate patient transfers.

---

### 3.5 Immutable Audit Trail & Centralized Error Pipeline

- **File Locations:**
  - Audit Helper: [api/src/lib/audit.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/lib/audit.js)
  - Migration: [db/migrations/001_identity_core.sql:55-70](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/001_identity_core.sql#L55-L70)
  - Error Handler: [api/src/middleware/error.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/middleware/error.js)
- **Implementation Mechanics:**
  - **Transaction-Scoped Audit Logging (`writeAudit`):** Executes on the active transaction client `client.query(...)`. If the enclosing transaction rolls back, the audit log rolls back with it, eliminating phantom audit entries.
  - **Uniform Error Envelope:** All API responses on failure format strictly as:
    ```json
    {
      "error": {
        "code": "Validation_Error",
        "message": "Invalid request payload or query parameters",
        "details": [{ "path": "phoneE164", "message": "Must be a valid phone number" }]
      }
    }
    ```

---

### 3.6 Automated Testing, Quality Verification & CI/CD Pipeline

- **File Locations:**
  - CI Pipeline: [.github/workflows/ci.yml](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/.github/workflows/ci.yml)
  - Concurrency Tests: [api/tests/concurrency.test.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/tests/concurrency.test.js)
  - Unit Tests: [api/tests/beds.test.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/tests/beds.test.js), [api/tests/patientValidation.test.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/tests/patientValidation.test.js)
- **Implementation Mechanics:**
  - **GitHub Actions Workflow:** Spawns a real `postgres:16` service container with health checks (`pg_isready`), sets up Node 20, installs dependencies via `npm ci`, applies database migrations (`npm run migrate up`), and runs the test suite.
  - **Empirical Concurrency Verification:** In [concurrency.test.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/tests/concurrency.test.js), creates 5 beds and fires 20 simultaneous HTTP POST requests to `/beds/:bedId/admit` using `Promise.allSettled`. Asserts that *exactly 5* requests succeed (HTTP 201) and *exactly 15* are rejected (HTTP 409), proving absolute database concurrency protection.

---

# Part 4 — End-to-End System Workflow (Start to Finish)

The following flowchart and sequence diagram map the complete journey of hospital data through MetroCare:

```mermaid
sequenceDiagram
    autonumber
    actor Staff as Front Desk / Nurse / Doctor
    participant Web as React 18 Frontend
    participant API as Express 5 Core API
    participant Micro as FastAPI Analytics
    participant DB as PostgreSQL 16 DB

    %% 1. Boot & Auth
    Note over Staff,DB: Phase 1: Boot & Authentication
    Staff->>Web: Enters credentials (email, password)
    Web->>API: POST /api/v1/auth/login
    API->>DB: SELECT user, password_hash, token_version FROM app_user
    DB-->>API: User record (failed_logins, locked_until)
    API->>API: Verify password via Argon2id (timing-safe)
    API->>DB: Reset failed_logins = 0, fetch roles
    API-->>Web: Return 15m JWT + Hospital Context
    Web->>Web: Store in AuthContext & redirect to dashboard

    %% 2. Patient Intake
    Note over Staff,DB: Phase 2: Patient Registration & Intake
    Staff->>Web: Registers new patient
    Web->>API: POST /api/v1/patients (payload + JWT)
    API->>API: Validate via Zod (E.164 phone & past calendar DOB)
    API->>DB: BEGIN withTransaction
    API->>DB: pg_advisory_xact_lock(phone_hash)
    API->>DB: INSERT INTO patient (gen_random_uuid, UHID)
    API->>DB: COMMIT & writeAudit
    API-->>Web: HTTP 201 Created (patient_id, UHID)

    %% 3. Triage & Waitlist
    Note over Staff,DB: Phase 3: Outpatient Triage & Inpatient Waitlisting
    Staff->>Web: Escalates patient to Inpatient Bed Waitlist
    Web->>API: POST /waitlist (patientId, priority, wardType)
    API->>DB: INSERT INTO waitlist (status='WAITING')
    API-->>Web: HTTP 201 Added to Waitlist

    %% 4. Bed Allocation & Concurrency
    Note over Staff,DB: Phase 4: Atomic Bed Allocation
    Staff->>Web: Selects available bed & clicks Admit
    Web->>API: POST /beds/:bedId/admit
    API->>DB: BEGIN withTransaction
    API->>DB: SELECT bed_id, status FROM bed FOR UPDATE SKIP LOCKED
    API->>API: canTransition(AVAILABLE -> OCCUPIED)
    API->>DB: UPDATE bed SET status='OCCUPIED', row_version = row_version + 1
    API->>DB: INSERT INTO admission (status='ACTIVE')
    API->>DB: INSERT INTO bed_assignment (released_at=NULL)
    API->>DB: UPDATE waitlist SET status='ADMITTED' WHERE patient_id=...
    API->>DB: COMMIT & writeAudit
    API-->>Web: HTTP 201 Bed Allocated

    %% 5. Housekeeping & Discharge
    Note over Staff,DB: Phase 5: Discharge & Housekeeping Turnaround
    Staff->>Web: Clicks Discharge Patient
    Web->>API: POST /beds/:bedId/discharge
    API->>DB: BEGIN withTransaction
    API->>DB: UPDATE admission SET status='DISCHARGED', discharged_at=now()
    API->>DB: UPDATE bed_assignment SET released_at=now()
    API->>DB: UPDATE bed SET status='CLEANING' (NOT Available)
    API->>DB: INSERT INTO housekeeping_task (status='PENDING')
    API->>DB: COMMIT & writeAudit
    API-->>Web: Bed transitioned to CLEANING
    Staff->>Web: Housekeeping completes sanitization
    Web->>API: POST /housekeeping/:taskId/complete
    API->>DB: UPDATE bed SET status='AVAILABLE'
    API-->>Web: Bed restored to AVAILABLE

    %% 6. Regional Strain & Referral
    Note over Staff,DB: Phase 6: Regional Hospital Strain & Idempotent Referral
    Web->>API: GET /api/v1/city/capacity
    API->>DB: SELECT * FROM v_hospital_capacity
    DB-->>API: Multi-hospital metrics (Zero PHI)
    API->>Micro: POST /city/strain-index (ICU, Ward, OPD metrics)
    Micro-->>API: HSI Score, Severity Category, Recommended Referrals
    API-->>Web: Render Regional Map & Strain Gauges
    Staff->>Web: Dispatches Patient Referral to Sister Hospital
    Web->>API: POST /api/v1/city/referrals (Idempotency-Key UUID)
    API->>API: Hash body (SHA-256)
    API->>DB: pg_try_advisory_xact_lock & check referral_replay
    API->>DB: INSERT INTO referral (origin, destination, patient)
    API->>DB: INSERT INTO referral_replay
    API-->>Web: HTTP 201 Referral Dispatched (Replay-Safe)
```

---

### Step-by-Step Operational Lifecycle Narrative

#### Phase 1: Boot, Diagnostics & Authentication
1. **Server Initialization:** Express boots on port 3000, establishes a connection pool via `pg.Pool` ([db.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/lib/db.js)) with TLS support for Supabase, runs database migrations, and exposes `GET /health`.
2. **Staff Login:** Clinicians enter credentials into the React frontend. [auth.controller.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/controllers/auth.controller.js) unmarshals the request, [auth.service.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/services/auth.service.js) verifies passwords using constant-time Argon2id hashing, enforces the 5-attempt lockout counter, and returns an encrypted 15-minute JWT signed with the user's assigned hospital role.
3. **Session Persistence:** React caches the token in `localStorage`, hydrates `AuthContext`, and mounts `AppShell` with role-filtered sidebar navigation.

#### Phase 2: Patient Registration & Inpatient Waitlist
1. **Intake Registration:** Front desk navigates to [PatientsPage.jsx](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/web/src/pages/PatientsPage.jsx). The client submits demographic data.
2. **Validation & De-duplication:** [patient.controller.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/controllers/patient.controller.js) sanitizes phone numbers into E.164 standard, checks biological date bounds, acquires an advisory lock on the phone number hash, generates a collision-resistant `UHID-YYYY-XXXXXX`, and commits the record to `patient`.
3. **Triage Escalation:** If emergency beds are full, the clinician posts to `/waitlist`. The patient enters `waitlist` with `status = 'WAITING'` and an urgency priority tag (`ROUTINE`, `URGENT`, `EMERGENCY`).

#### Phase 3: High-Concurrency Bed Allocation
1. **Bed Selection:** A nurse opens [BedsPage.jsx](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/web/src/pages/BedsPage.jsx), which polls `GET /beds` via `usePolling` without layout thrashing.
2. **Pessimistic Locking:** The nurse selects Bed 204 and clicks Admit. The backend opens an ACID transaction (`withTransaction`), executes `SELECT ... FOR UPDATE SKIP LOCKED` on `bed`, verifies the patient has no other active admission, checks `bedStateMachine.canTransition('AVAILABLE', 'OCCUPIED')`, updates the bed status, increments `row_version`, creates the `admission` and `bed_assignment` records, marks any active waitlist row as `ADMITTED`, and commits.
3. **Collision Resistance:** Any competing staff member attempting to admit into Bed 204 at the exact same millisecond receives an immediate HTTP 409 `Bed not available or already locked`, preventing double occupancy.

#### Phase 4: Intra-Facility Transfer & Housekeeping Turnaround
1. **Ward Transfer:** When a patient's condition escalates, staff call `POST /beds/:bedId/transfer` providing a target bed. The transaction releases the previous bed assignment (`released_at = now()`), transitions the old bed to `CLEANING`, acquires a lock on the target bed, and binds the existing active `admission` to the new bed.
2. **Discharge & Sanitization:** Upon discharge, `POST /beds/:bedId/discharge` closes the active `admission` and `bed_assignment`, but marks the bed as `CLEANING`. It automatically inserts a row into `housekeeping_task`.
3. **Housekeeping Completion:** Housekeeping staff view tasks in [HousekeepingPage.jsx](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/web/src/pages/HousekeepingPage.jsx). Clicking Complete calls `POST /housekeeping/:taskId/complete`, which verifies the bed is currently `CLEANING`, executes `canTransition('CLEANING', 'AVAILABLE')`, and restores the bed to `AVAILABLE` for subsequent patient intake.

#### Phase 5: Regional Capacity Monitoring & Idempotent Referrals
1. **City Overview:** Regional directors open [CityPage.jsx](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/web/src/pages/CityPage.jsx). The page calls `GET /api/v1/city/overview`, which executes `v_hospital_capacity` in PostgreSQL.
2. **Analytics Scoring:** The API sends the live bed and queue rollups to the FastAPI microservice (`POST /city/strain-index`). The Python engine calculates the Healthcare Strain Index (HSI) and runs the distance-decayed referral recommendation algorithm.
3. **Idempotent Inter-Hospital Referral:** When a local facility enters high strain ($\text{HSI} \ge 0.85$), clinicians dispatch a referral to a sister facility. Protected by `idempotencyGuard`, the request includes a UUID `Idempotency-Key`. The backend locks the key via `pg_try_advisory_xact_lock`, writes a pre-claim in `referral_replay`, verifies origin and destination hospital IDs, creates the referral record with an expiration timer, and returns HTTP 201. Transient network drops that re-send the payload receive the safely replayed response without duplicate database mutations.

#### Phase 6: Continuous Integration & Automated Deployment
1. **GitHub Actions CI:** Every pull request triggers [.github/workflows/ci.yml](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/.github/workflows/ci.yml). Spawns a real PostgreSQL 16 container, migrates the schema via `node-pg-migrate`, and executes the 50-test suite across unit, validation, and multi-client concurrency suites.
2. **Vercel Cloud Deployment:** Merges to `main` deploy the Express API to Vercel Serverless Functions (configured with TLS pooling in [db.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/lib/db.js)) and builds the Vite React client into a production SPA.

---

## Verification & Academic Checklist Summary

| Evaluation Dimension | Academic Syllabus Criteria | MetroCare Implementation & Evidence | Verified Source Location |
| :--- | :--- | :--- | :--- |
| **AP: Asynchronous Runtime** | Non-blocking I/O, Event Loop, native stdlib | `async/await`, `Promise.allSettled`, `node:crypto`, `node:events`, `node:test` | [lib/events.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/lib/events.js)<br>[tests/concurrency.test.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/tests/concurrency.test.js) |
| **AP: Middleware Pipelines** | Express request lifecycle, error handling | 10-stage sequential pipeline in `app.js`, 4-arg centralized error handler | [app.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/app.js)<br>[middleware/error.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/middleware/error.js) |
| **AP: Architecture & Design** | MVC pattern, Service layer, Validation | Express.Router modularization, Zod schemas, OOP `AppError` inheritance tree | [controllers/](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/controllers)<br>[services/](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/services)<br>[lib/errors.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/lib/errors.js) |
| **AP: Frontend Engineering** | React routing, state, resilience | React Router v6 guards, AuthContext, `usePolling` cache retention | [web/src/App.jsx](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/web/src/App.jsx)<br>[web/src/hooks/usePolling.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/web/src/hooks/usePolling.js) |
| **AP: Dual Backend** | Inter-service IPC, microservices | FastAPI service, `secrets.compare_digest`, Erlang-C, HSI optimization | [analytics/main.py](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/analytics/main.py)<br>[analytics/core/city_analytics.py](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/analytics/core/city_analytics.py) |
| **DE: Relational Normalization**| 1NF through BCNF normalization | Normalized 15-entity schema, atomic scalar fields, zero transitive dependency | [db/migrations/001_identity_core.sql](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/001_identity_core.sql) through `007` |
| **DE: Relational Integrity** | Keys, constraints, enums, triggers | UUID PKs, composite FKs (`patient_id, hospital_id`), ENUMs, `set_updated_at` trigger | [db/migrations/002_ward_bed_assignment.sql](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/002_ward_bed_assignment.sql)<br>[005_admission.sql](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/005_admission.sql) |
| **DE: Advanced Indexing** | Partial indexes, performance tuning | Filtered partial unique indexes (`WHERE released_at IS NULL`, `WHERE status='ACTIVE'`) | [db/migrations/002:59](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/002_ward_bed_assignment.sql#L59)<br>[db/migrations/005:26](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/005_admission.sql#L26) |
| **DE: Concurrency & ACID** | Transactions, row locks, advisory locks | `withTransaction`, `SELECT ... FOR UPDATE SKIP LOCKED`, `pg_advisory_xact_lock` | [lib/db.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/lib/db.js)<br>[routes/beds.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/routes/beds.js)<br>[middleware/idempotency.js](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/middleware/idempotency.js) |
| **DE: Advanced SQL Queries** | CTEs, recursive queries, views | `v_hospital_capacity` (3 CTEs + FILTER), `searchPatients` (pagination), `WITH RECURSIVE` | [db/migrations/006:33](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/db/migrations/006_city_referral_and_capacity.sql#L33)<br>[services/patient.service.js:233](file:///Users/chinmaya/Chinmay_Workspace/Academics/ap-project/api/src/services/patient.service.js#L233) |\n