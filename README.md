# CampusDrive — Cloud Hackathon 2026 (Problem 3)

## 1. Project Overview

Isolated multi-tenant SaaS file sharing for ABES clubs with quotas, versioning, and expiring links.

CampusDrive allows multiple student clubs, societies, and departments to share documents securely inside one application while enforcing complete tenant isolation, private cloud object storage, automatic 3-version retention, SHA-256 content deduplication, and 10-minute expiring share links.

### Key Features

- **Multi-Tenant Workspaces**: Create isolated clubs/departments (Owner role) or join via 8-character invite codes (Member role).
- **Strict Tenant Isolation**: Active tenant membership is always resolved server-side from MongoDB — frontend-supplied tenant IDs are never trusted.
- **Private Cloud Object Storage**: Uploaded files stream from memory directly to a private Supabase Storage bucket (zero local disk storage, zero public bucket URLs).
- **Storage Quota Enforcement**: Every tenant gets **15 MB**. Overflows return HTTP `413` with exact used, requested, available, and max-allowed byte counts.
- **SHA-256 Deduplication (Bonus)**: Identical content within the same tenant shares one cloud object and counts only once toward quota.
- **File Versioning & Auto-Eviction**: Uploading the same filename creates a new version, retains the latest **3** versions, automatically deletes older versions from Supabase Storage, and supports restoring previous versions.
- **Expiring Share Links**: Generates 256-bit random tokens valid for **10 minutes** with no login required; expired or deleted links return HTTP `410 Gone`.
- **In-Browser Previews (Bonus)**: Authenticated and public share-link previews for PDF, PNG, JPG, and JPEG files.
- **Storage Usage Over Time (Bonus)**: Real MongoDB `StorageSnapshot` time-series data plotted with Recharts.
- **Tenant Activity Logs**: Audit trail recording every upload, download, share, restore, and deletion.
- **Role-Based Access Control**: Owners can rotate invite codes, change member roles, remove members, and delete any workspace file.

---

## 2. System Parameters and Configuration File

All mandatory hackathon limits are defined in a single central configuration file:

**[`backend/config/systemConfig.js`](backend/config/systemConfig.js)**

| Parameter | Value | Enforcement |
| --- | --- | --- |
| `MAX_TENANT_STORAGE_MB` | `15 MB` (`15,728,640 bytes`) | Aggregated across unique retained `TenantBlob` objects per tenant; returns HTTP `413` on overflow |
| `SHARE_LINK_EXPIRY_MINUTES` | `10 minutes` (`600,000 ms`) | Checked on every `GET /s/:token` and `GET /api/share/:token`; returns HTTP `410 Gone` after expiry |
| `MAX_RETAINED_VERSIONS` | `3` | Automatically deletes oldest `FileVersion` and unreferenced Supabase blob when version 4 is uploaded or restored |
| `ALLOWED_EXTENSIONS` | `pdf`, `png`, `jpg`, `jpeg`, `docx` | Verified by extension, MIME type, **and** binary file-header magic bytes |
| `DEDUPLICATION_ENABLED` | `true` | SHA-256 content hash scoped strictly per `(tenantId, contentHash)` |

The frontend fetches live non-sensitive parameters from `GET /api/config` so UI labels and client checks always match the backend.

---

## 3. Technical Architecture

![CampusDrive System Architecture](docs/architecture.png)

### Tech Stack

| Layer | Technology | Hosting |
| --- | --- | --- |
| Frontend | React 18, Vite, React Router, Tailwind CSS, Axios, Lucide React, Recharts | Vercel (Hobby Free Tier) |
| Backend | Node.js, Express.js, JWT, bcryptjs, Multer (memoryStorage), Helmet, express-rate-limit | Render (Free Web Service) |
| Database | MongoDB Atlas (Mongoose ODM) | MongoDB Atlas (Free M0 Shared Cluster) |
| Object Storage | Supabase Storage (Private Bucket, `@supabase/supabase-js`) | Supabase (Free Tier) |

### Data Isolation & Security Flow

1. **Authentication**: Passwords hashed with `bcrypt` (12 salt rounds). JWTs include a `tokenVersion` field so server-side logout immediately revokes issued tokens.
2. **Tenant Isolation**: Protected routes execute `requireTenant`, which looks up the user's verified `Membership` record in MongoDB. Cross-tenant file access returns `404`; cross-tenant usage queries (`GET /api/tenants/:id/usage`) return `403 Forbidden`.
3. **Storage Privacy**: All objects live under `tenants/{tenantId}/blobs/{sha256}.{ext}` inside a private bucket (`public: false`). Downloads and expiring share links proxy through Express using the backend service-role key, so permanent Supabase URLs are never exposed.
4. **Magic-Byte Validation**: Uploading a spoofed file (e.g., text renamed to `.pdf`) is rejected by inspecting binary header signatures (`%PDF`, PNG header, `FF D8 FF`, ZIP/DOCX `PK\x03\x04`).

---

## 4. Proof of Zero Cost

CampusDrive uses **exclusively free-tier cloud services** with no credit card required for any configured component:

| Service | Tier Used | Free Limits | Cost |
| --- | --- | --- | --- |
| **GitHub** | Free Personal Repo | Unlimited public/private repos | ₹0 / $0 |
| **Vercel** | Hobby (Free) | 100 GB bandwidth/mo, automatic HTTPS & SPA deploys | ₹0 / $0 |
| **Render** | Free Web Service | 750 free instance hours/mo, automatic HTTPS, Git deploys | ₹0 / $0 |
| **MongoDB Atlas** | M0 Shared (Free) | 512 MB storage, TLS encrypted replica set | ₹0 / $0 |
| **Supabase Storage** | Free Tier | 1 GB private object storage, 2 GB bandwidth/mo | ₹0 / $0 |

> **Honesty Note**: No paid plans or pay-as-you-go services are configured in this repository. Production deployment requires creating/connecting the free-tier Atlas, Supabase, Render, and Vercel accounts listed below.

---

## 5. Scaling to 800 Users

How CampusDrive evolves cleanly from a hackathon demo to **800 concurrent ABES students** across ~40 clubs/departments:

1. **Storage & Quota Math**: 40 tenants × 15 MB = **600 MB** maximum logical storage — comfortably fits within Supabase Free (1 GB) and MongoDB Atlas M0 metadata (< 50 MB for thousands of documents). Per-tenant SHA-256 deduplication reduces repeated club assets further.
2. **Backend Compute**:
   - Upgrade Render from sleeping Free tier to always-on container instances (horizontal auto-scaling behind a load balancer) since the Express API is completely stateless (no local disk files, JWT auth).
   - Enable Redis caching for `GET /api/config`, active tenant summaries, and rate-limit stores (`rate-limit-redis`).
3. **Database Performance**:
   - Existing compound indexes (`{ tenantId: 1, normalizedName: 1 }`, `{ tenantId: 1, contentHash: 1 }`, `{ tenantId: 1, createdAt: -1 }`, `{ userId: 1, tenantId: 1 }`) keep queries O(log n) even at 100k+ records.
   - Move `StorageSnapshot` writes to a batched aggregation or Atlas time-series collection to reduce write amplification.
4. **Object Storage Bandwidth**:
   - Replace Express byte-proxying on large downloads with **short-lived (60-second) Supabase signed URLs** generated only after backend auth/tenant/TTL checks, eliminating backend egress bottlenecks while keeping the bucket private.
5. **Uploads & Async Cleanup**:
   - Offload orphaned blob deletions and heavy PDF indexing to a lightweight background queue (e.g., BullMQ / cron sweep) and enforce direct-to-storage presigned uploads for larger files.

---

## 6. Setup and API Documentation

### Repository Structure

```text
cloud-project/
├── backend/
│   ├── config/          # systemConfig.js (single source of truth) & db.js
│   ├── controllers/     # auth, tenant, file, share, activity
│   ├── middleware/      # auth/RBAC, memory-only multer upload, error handler
│   ├── models/          # 9 Mongoose schemas (User, Tenant, Membership, File, FileVersion, TenantBlob, ShareLink, ActivityLog, StorageSnapshot)
│   ├── routes/          # REST API routers
│   ├── services/        # Supabase Storage, Quota engine, Activity logger
│   ├── tests/           # End-to-end automated API test suite (node:test)
│   ├── utils/           # SHA-256, magic bytes, formatters, git commit helper
│   ├── app.js           # Express app factory
│   ├── server.js        # Entrypoint
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/  # UploadModal, ShareModal, FilePreviewModal, ConfirmModal, etc.
│   │   ├── context/     # AuthContext & ToastContext
│   │   ├── layouts/     # DashboardLayout (responsive sidebar + workspace switcher)
│   │   ├── pages/       # All 16 SaaS pages
│   │   ├── services/    # Axios API client
│   │   └── utils/       # Formatters & type metadata
│   ├── vercel.json      # SPA fallback routing
│   └── package.json
├── docs/
│   └── architecture.png
├── render.yaml          # One-click Render Blueprint
├── .env.example
├── .gitignore
└── README.md
```

### Local Installation

```bash
# 1. Clone repository
git clone https://github.com/AnantKumarTech/cloud-project.git
cd cloud-project

# 2. Install & configure backend
cd backend
npm install
cp ../.env.example .env
# Fill in ROLL_NO, MONGODB_URI, JWT_SECRET, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
npm run dev

# 3. Install & start frontend (in a new terminal)
cd ../frontend
npm install
# Create frontend/.env with VITE_API_URL=http://localhost:5000
npm run dev
```

### Running Automated Backend Tests

```bash
cd backend
npm test
```

The test suite spins up an isolated in-memory MongoDB server and verifies all 11 critical flows (health check, config limits, auth + logout revocation, tenant creation/invite/RBAC, unsupported/spoofed file rejection, SHA-256 deduplication, 3-version auto-eviction & restore, 10-minute share link expiry returning HTTP 410, strict cross-tenant isolation, 15 MB quota rejection with exact bytes, and activity logging).

### Environment Variables

See [`.env.example`](.env.example):

- **Backend (Render)**: `PORT`, `NODE_ENV`, `ROLL_NO`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET`, `FRONTEND_URL`, `ALLOWED_ORIGINS`
- **Frontend (Vercel)**: `VITE_API_URL`

### Cloud Service Setup Guide (Free Tier — Vercel Services)

CampusDrive deploys **both services together in one Vercel project** using **Vercel Services** ([`vercel.json`](vercel.json)):

- **`campusdrive-api`** (`backend/`, Express, entrypoint `server.js`) — public on `/health`, `/api/*`, and raw/download `/s/:token` requests.
- **`frontend`** (`frontend/`, Vite React SPA) — public catch-all `/*` (including browser `/s/:token` share pages).

Run both services together locally with:

```bash
vercel dev
```

1. **MongoDB Atlas (Database)**:
   - Sign up on MongoDB Atlas → Create a **Free M0** cluster → Create a database user → Under Network Access allow `0.0.0.0/0` → Copy the connection string into `MONGODB_URI` (include `/campusdrive` before `?`).
2. **Supabase Storage (Private Bucket)**:
   - Sign up on Supabase → Create a Free project → Go to **Storage** → Create bucket named `campusdrive-files` with **Public bucket = OFF** → Go to **Settings → API** → Copy Project URL (`SUPABASE_URL`) and `service_role` key (`SUPABASE_SERVICE_ROLE_KEY`). Never commit this key or expose it to the frontend.
3. **Vercel (Multi-Service Project — One Deploy)**:
   - Go to Vercel Dashboard → **Add New → Project** → Import `AnantKumarTech/cloud-project`.
   - Leave **Root Directory** at the **repository root** (root [`vercel.json`](vercel.json) defines both `campusdrive-api` and `frontend`).
   - Add these Environment Variables: `ROLL_NO`, `MONGODB_URI`, `JWT_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET=campusdrive-files` (leave `VITE_API_URL` empty for same-origin API calls).
   - Click **Deploy**.
   - **Important Vercel Hobby Note**: Vercel caps Function request bodies at **4.5 MB**. Total tenant quota remains **15 MB** (multiple files up to 4.5 MB each). If you need single-file uploads between 4.5 MB and 15 MB, deploy `backend/` separately on Render via [`render.yaml`](render.yaml) and set `VITE_API_URL`.

> **Smart `/s/:token` Routing**: Opening `https://<your-app>.vercel.app/s/<TOKEN>` in a browser (`Accept: text/html`) routes to the `frontend` React share page with countdown and preview, while `curl https://<your-app>.vercel.app/s/<TOKEN>`, `?download=1`, and `?inline=true` route to `campusdrive-api` and stream the file directly (returning HTTP `410 Gone` after 10 minutes).

### REST API Endpoints

#### Mandatory Hackathon Endpoints

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Returns `{ roll_no, problem: 3, commit }` with actual Git commit hash |
| `POST` | `/api/files` | JWT + Tenant | Upload file (`multipart/form-data`, field: `file`), handles dedup, quota & versioning |
| `GET` | `/api/files` | JWT + Tenant | List files (`?q=`, `?type=`, `?sort=date\|name\|size`, `?order=asc\|desc`) |
| `POST` | `/api/files/:id/share` | JWT + Tenant | Generate 10-minute expiring share link |
| `GET` | `/s/:token` | Public | Stream shared file (returns HTTP `410 Gone` after 10 min) |
| `GET` | `/api/tenants/:id/usage` | JWT + Tenant | Usage stats, quota %, dedup savings, snapshots (returns `403` cross-tenant) |

#### Additional Endpoints

| Category | Method & Endpoint | Description |
| --- | --- | --- |
| **Config** | `GET /api/config` | Returns central system limits (public, non-sensitive) |
| **Auth** | `POST /api/auth/register` | Register new user |
| **Auth** | `POST /api/auth/login` | Login and receive JWT |
| **Auth** | `POST /api/auth/logout` | Server-side token revocation via `tokenVersion++` |
| **Auth** | `GET /api/auth/me` | Current user, memberships, active workspace, usage |
| **Auth** | `PATCH /api/auth/profile` | Update user name |
| **Auth** | `PATCH /api/auth/password` | Change password & revoke old sessions |
| **Tenants** | `POST /api/tenants` | Create workspace (creator becomes Owner) |
| **Tenants** | `POST /api/tenants/join` | Join workspace with invite code (becomes Member) |
| **Tenants** | `POST /api/tenants/switch` | Switch active workspace among verified memberships |
| **Tenants** | `GET /api/tenants/current` | Active workspace details |
| **Tenants** | `GET /api/tenants/members` | List workspace members |
| **Tenants** | `POST /api/tenants/invite/regenerate` | Rotate invite code (Owner only) |
| **Tenants** | `PATCH /api/tenants/members/:memberId/role` | Update member role (Owner only) |
| **Tenants** | `DELETE /api/tenants/members/:memberId` | Remove member (Owner only) |
| **Files** | `GET /api/files/:id` | File metadata, version history, active shares count |
| **Files** | `GET /api/files/:id/download` | Download/preview (`?version=N&inline=true`) |
| **Files** | `GET /api/files/:id/versions` | List up to 3 retained versions |
| **Files** | `POST /api/files/:id/versions/:versionId/restore` | Restore older version as new current version |
| **Files** | `DELETE /api/files/:id` | Delete file, all versions & unreferenced cloud blobs |
| **Sharing** | `GET /api/files/:id/shares` | Recent share links for a file |
| **Sharing** | `GET /api/share/:token` | Public metadata for `/s/:token` UI (`410` if expired) |
| **Activity** | `GET /api/activities` | Tenant-scoped audit logs (`?action=&q=&page=&limit=`) |

---

## 7. Important Links

| Resource | URL |
| --- | --- |
| **GitHub Repository** | https://github.com/AnantKumarTech/cloud-project |
| **Frontend Deployment (Vercel)** | _Pending user Vercel deployment — update after deploy_ |
| **Backend Deployment (Render)** | _Pending user Render deployment — update after deploy_ |
| **Backend Health Endpoint** | _Pending user Render deployment (`<BACKEND_URL>/health`)_ |

---

## 8. Declaration and AI Tools Used

I declare that CampusDrive was developed for **Cloud Hackathon 2026 — Problem 3** using free-tier cloud services only, with no hardcoded credentials or fabricated test/deployment claims. All backend API flows were verified against an automated end-to-end test suite, and the frontend production bundle was verified with Vite.

**AI Tools Used**: Google Antigravity coding assistant was used for architecture scaffolding, boilerplate generation, UI styling, automated test authoring, and documentation drafting. All code, configurations, and security controls are structured for full understanding and viva explanation.
