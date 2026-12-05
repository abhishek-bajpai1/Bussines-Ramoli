# Business Customer Onboarding Portal — System Architecture

> **Version:** 1.0  
> **Scope:** Customer-facing Business Onboarding Portal (India)  
> **Architecture Style:** Modular Monolith (Initial Release)  
> **Stack:** Next.js (React + TypeScript + Tailwind CSS) · Node.js / Express (TypeScript) · MongoDB (Mongoose) · Cloudinary (Authenticated Storage)

---

## 1. Architectural Principles & Scope Boundary

This architecture strictly implements the **customer-facing** Business Customer Onboarding Portal defined in the PRD:

- **Strict Customer Isolation:** Every API endpoint enforces server-side ownership checks (`application.userId === req.user.id`). Customers can only view or mutate their own applications, entities, documents, and requests.
- **Zero Internal Leakage:** Internal operations, maker-checker reviews, risk scoring, and internal verification notes are excluded from this portal and its APIs. Only approved customer-facing statuses and messages are ever exposed.
- **Modular Monolith:** Clean domain modules inside a single Express backend make initial delivery fast while preserving clear boundaries for future extraction (e.g., KYC/Verification microservice in P2).
- **Defense in Depth:** Server-side validation (Zod) mirrors frontend validation; Cloudinary secrets stay strictly on the server; OTPs are hashed with TTL and rate-limited; submission is idempotent.

---

## 2. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Client["Customer Browser (Desktop / Tablet / Mobile)"]
        UI["Next.js App Router UI\n(React + TypeScript + Tailwind)"]
    end

    subgraph Backend["Node.js / Express Modular Monolith (REST API)"]
        GW["Security & Middleware Layer\n(Helmet, CORS, Rate Limiter, JWT Cookie Auth, Zod Validation)"]
        
        subgraph Modules["Domain Modules"]
            M_AUTH["Auth & OTP Module"]
            M_APP["Applications & Wizard Module"]
            M_RULES["Constitution Rules & Checklist Engine"]
            M_DOCS["Document & Cloudinary Module"]
            M_TRACK["Tracking, Requests & Notifications Module"]
        end
    end

    subgraph Data["Persistence & External Services"]
        MONGO[("MongoDB\n(10 PRD Collections + OTP TTL)")]
        CLOUD["Cloudinary\n(Authenticated / Private Assets)"]
        NOTIFY["Email / SMS Provider\n(Pluggable Adapter + Dev Console)"]
    end

    UI -->|"HTTPS + HttpOnly Cookie / REST JSON"| GW
    GW --> M_AUTH
    GW --> M_APP
    GW --> M_RULES
    GW --> M_DOCS
    GW --> M_TRACK

    M_AUTH --> MONGO
    M_AUTH --> NOTIFY
    M_APP --> MONGO
    M_APP --> M_RULES
    M_DOCS --> MONGO
    M_DOCS --> CLOUD
    M_TRACK --> MONGO
    M_TRACK --> NOTIFY
```

---

## 3. Repository & Directory Structure

```text
.
├── ARCHITECTURE.md                  # System architecture & technical blueprint
├── backend/                         # Node.js + Express + TypeScript REST API
│   ├── src/
│   │   ├── app.ts                   # Express app setup, middleware, routes, error handler
│   │   ├── server.ts                # DB bootstrap & HTTP server startup
│   │   ├── config/
│   │   │   ├── env.ts               # Validated environment configuration
│   │   │   ├── db.ts                # MongoDB connection & graceful shutdown
│   │   │   └── constitutionRules.ts # Indian constitution rules & dynamic document checklists
│   │   ├── middleware/
│   │   │   ├── auth.ts              # JWT cookie/bearer verification
│   │   │   ├── ownership.ts         # Application ownership & editable-state guards
│   │   │   ├── rateLimit.ts         # OTP, login, upload, and general rate limiters
│   │   │   ├── validate.ts          # Zod schema validation middleware
│   │   │   └── errorHandler.ts      # Safe, non-leaking error serializer
│   │   ├── models/                  # Mongoose models (all 10 PRD domains + OTP)
│   │   │   ├── User.ts
│   │   │   ├── OtpChallenge.ts
│   │   │   ├── Application.ts
│   │   │   ├── Customer.ts
│   │   │   ├── BusinessPerson.ts
│   │   │   ├── Signatory.ts
│   │   │   ├── Ownership.ts
│   │   │   ├── Document.ts
│   │   │   ├── CustomerRequest.ts
│   │   │   ├── Consent.ts
│   │   │   └── Notification.ts
│   │   ├── services/
│   │   │   ├── cloudinary.service.ts # Signed upload, magic-byte check, short-lived URLs, local dev fallback
│   │   │   ├── notification.service.ts # Email/SMS abstraction + notification audit log
│   │   │   ├── otp.service.ts        # Cryptographic OTP generation, hashing, verification
│   │   │   └── validation.service.ts # Full application completeness & constitution validator
│   │   ├── routes/
│   │   │   ├── auth.routes.ts
│   │   │   ├── config.routes.ts
│   │   │   ├── applications.routes.ts
│   │   │   ├── documents.routes.ts
│   │   │   └── tracking.routes.ts
│   │   └── utils/
│   │       ├── reference.ts         # Unique BCO-YYYY-XXXXXX generator
│   │       └── fileMagic.ts         # Server-side PDF/JPG/PNG magic-byte inspector
│   ├── package.json
│   ├── tsconfig.json
│   └── .env.example
└── frontend/                        # Next.js (App Router) + React + TypeScript + Tailwind
    ├── src/
    │   ├── app/
    │   │   ├── layout.tsx           # Root layout, AuthProvider, accessible landmarks
    │   │   ├── page.tsx             # Welcome & Onboarding Overview
    │   │   ├── auth/page.tsx        # Register, OTP Verify, Login & Safe Account Recovery
    │   │   ├── dashboard/page.tsx   # Customer Applications List, Resume Draft, Track Status
    │   │   └── applications/
    │   │       └── [id]/
    │   │           ├── page.tsx     # Multi-step Guided Onboarding Wizard (Steps 1–8)
    │   │           └── track/page.tsx # Confirmation, Timeline, Action Required & Resubmission
    │   ├── components/
    │   │   ├── layout/              # Navbar, StepperSidebar, MobileProgressBar
    │   │   ├── ui/                  # Accessible Modal/Dialog, Alert, Badge, FormField, Spinner
    │   │   └── wizard/              # Modular step forms (Business, Address, People, Signatories, Ownership, Documents, Review, Declaration)
    │   ├── lib/
    │   │   ├── api.ts               # Typed API client with credentials & error normalization
    │   │   ├── auth-context.tsx     # Client session state
    │   │   └── types.ts             # Shared domain TypeScript interfaces
    ├── package.json
    ├── next.config.ts
    └── .env.example
```

---

## 4. MongoDB Data Architecture (10 PRD Collections + OTP)

All business records are scoped by `applicationId` and `userId` to enforce single-query ownership verification and fast indexed lookups.

| Collection | Purpose | Key Fields & Indexes |
| --- | --- | --- |
| `users` | Customer identity & contact verification state | `email` (unique), `mobile` (unique), `fullName`, `emailVerified`, `mobileVerified`, `passwordHash` (optional fallback), `lastLoginAt` |
| `otp_challenges` | Ephemeral hashed OTP tokens | `channel` (`EMAIL`/`MOBILE`), `target`, `purpose` (`REGISTER`/`LOGIN`/`RECOVERY`), `codeHash`, `attempts`, `expiresAt` (TTL index) |
| `applications` | Onboarding application header & lifecycle | `referenceNumber` (unique `BCO-YYYY-XXXXXX`), `userId` (indexed), `status` (enum of 8 customer-facing statuses), `currentStep`, `completedSteps[]`, `idempotencyKey` (sparse unique), `submittedAt`, `statusHistory[]` (customer-safe messages only) |
| `customers` | Business profile & addresses (1:1 per application) | `applicationId` (unique), `userId`, `legalName`, `tradeName`, `constitutionType`, `pan`, `gstin`, `cin`, `llpin`, `incorporationDate`, `businessActivity`, `industry`, `turnoverBand`, `employeeCount`, `registeredAddress`, `communicationSameAsRegistered`, `communicationAddress`, `operatingAddress` |
| `business_people` | Directors, promoters, partners & proprietors | `applicationId` (indexed), `userId`, `fullName`, `designation`, `roleType`, `dateOfBirth`, `pan`, `email`, `mobile`, `ownershipPercentage`, `address` |
| `signatories` | Authorized signatories & authorization details | `applicationId` (indexed), `userId`, `fullName`, `designation`, `email`, `mobile`, `authorizationType`, `isPrimaryDeclarationSignatory`, `authorizationDocumentId` |
| `ownerships` | Shareholding & beneficial ownership records | `applicationId` (indexed), `userId`, `ownerName`, `ownerType` (`INDIVIDUAL`/`ENTITY`), `ownershipPercentage`, `isBeneficialOwner`, `panOrId` |
| `documents` | Document metadata & Cloudinary asset references | `applicationId` (indexed), `userId`, `categoryCode`, `categoryLabel`, `originalFilename`, `mimeType`, `sizeBytes`, `storageProvider` (`cloudinary`/`local`), `cloudinaryAssetId`, `cloudinaryPublicId`, `cloudinaryResourceType`, `version`, `customerStatus` (`UPLOADED`/`ACCEPTED`/`ACTION_REQUIRED`/`REPLACED`), `resubmissionInstruction`, `auditTrail[]` |
| `customer_requests` | Customer-visible additional info/doc requests | `applicationId` (indexed), `userId`, `title`, `description`, `requestType` (`DOCUMENT`/`INFO_CORRECTION`), `targetDocumentCategory`, `status` (`OPEN`/`RESPONDED`/`RESOLVED`), `customerResponse`, `respondedAt` |
| `consents` | Versioned declarations & legal consent records | `applicationId` (indexed), `userId`, `declarationVersion`, `acceptedItems[]`, `signatoryName`, `acceptedAt`, `ipAddress`, `userAgent` |
| `notifications` | Customer notification delivery history | `userId` (indexed), `applicationId`, `channel` (`EMAIL`/`SMS`), `eventType`, `recipient`, `subject`, `status`, `sentAt` |

---

## 5. Authentication, OTP & Account Recovery Flow

```mermaid
sequenceDiagram
    participant C as Customer Browser
    participant API as Express Auth API
    participant DB as MongoDB
    participant N as Email/SMS Provider

    C->>API: POST /api/auth/otp/request { email, mobile, purpose }
    API->>API: Rate limit check (per IP + target)
    API->>DB: Store SHA-256 hashed 6-digit OTP (10 min TTL)
    API->>N: Send OTP (logged to console in dev mode)
    API-->>C: 200 OK (Generic non-enumerating message)

    C->>API: POST /api/auth/otp/verify { email, mobile, emailOtp, mobileOtp, fullName }
    API->>DB: Verify hash, expiry & attempt count (<= 5)
    API->>DB: Upsert User (mark emailVerified & mobileVerified)
    API-->>C: 200 OK + Set-Cookie (HttpOnly, SameSite=Lax JWT)
```

- **Safe Recovery:** `POST /api/auth/recovery/request` always returns an identical generic 200 response regardless of whether the email/mobile exists, preventing account enumeration.
- **Session Expiry:** JWT expires in `12h` (configurable), stored in an `HttpOnly` cookie, and cleared server-side on `POST /api/auth/logout`.

---

## 6. Dynamic Constitution Rules & Document Checklist Engine

Centralized in `backend/src/config/constitutionRules.ts` and exposed to the frontend via `GET /api/config/constitutions`:

- **Supported Constitutions:** `PROPRIETORSHIP`, `PARTNERSHIP`, `LLP`, `PRIVATE_LIMITED`, `PUBLIC_LIMITED`, `TRUST`, `SOCIETY`, `OTHER`.
- **Conditional Fields:**
  - `PRIVATE_LIMITED` / `PUBLIC_LIMITED`: `CIN` mandatory, min 2/3 directors respectively, shareholding required (must total 100%).
  - `LLP`: `LLPIN` mandatory, min 2 designated partners, ownership/contribution required.
  - `PARTNERSHIP`: min 2 partners, ownership/profit-sharing required.
  - `PROPRIETORSHIP`: 1 proprietor required, ownership optional/auto-100%.
  - `TRUST` / `SOCIETY`: trustees/office bearers required, shareholding optional.
  - **PAN** format validated (`^[A-Z]{5}[0-9]{4}[A-Z]$`); **GSTIN** optional/conditional (`^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$`); **PIN Code** validated (`^[1-9][0-9]{5}$`).
- **Dynamic Document Checklist:** Each constitution maps to required and optional document categories (e.g., Certificate of Incorporation, MOA/AOA, Partnership Deed, LLP Agreement, Trust Deed, Entity PAN, GST Certificate, Registered Address Proof, Board Resolution / Authorization Letter, Director/Proprietor KYC).

---

## 7. Document Upload & Cloudinary Security Architecture

1. **Server-Mediated Secure Upload:** Files are uploaded via `multipart/form-data` to `POST /api/applications/:id/documents` (memory buffer, max 5 MB).
2. **Server-Side Content Validation:**
   - Extension allowlist: `.pdf`, `.jpg`, `.jpeg`, `.png`.
   - **Magic-byte inspection** (`fileMagic.ts`) verifies actual file bytes (`%PDF`, `FFD8FF`, `89504E47`) so renamed executables or spoofed MIME types are rejected.
3. **Cloudinary Private/Authenticated Storage:**
   - Uploaded server-side with `type: 'authenticated'`, folder `onboarding/<applicationReference>/<categoryCode>`, and `resource_type: 'auto'` (or `'raw'`/`'image'`).
   - API secrets never leave the backend.
   - Metadata (`cloudinaryAssetId`, `cloudinaryPublicId`, `cloudinaryResourceType`, `version`, `originalFilename`) is persisted in MongoDB `documents`.
4. **Short-Lived Signed Access:**
   - `GET /api/applications/:id/documents/:docId/access` verifies ownership, logs an `ACCESSED` audit entry, and returns a short-lived signed URL (5-minute TTL).
5. **Graceful Local Development Fallback:**
   - If `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` are not configured, the service automatically stores files in a private local folder (`backend/.local_vault/`) and serves them via authenticated, short-lived HMAC-signed backend tokens so the full upload/preview/replace flow works immediately in development.

---

## 8. Customer-Visible Status Lifecycle & Idempotent Submission

| Status Code | Customer Label | Editable by Customer? |
| --- | --- | --- |
| `DRAFT` | Draft | Yes (full wizard editing) |
| `SUBMITTED` | Submitted | No (read-only) |
| `UNDER_REVIEW` | Under review | No (read-only) |
| `ACTION_REQUIRED` | Action required | Targeted resubmission & document upload only |
| `ON_HOLD` | On hold | No (shows customer-safe explanation) |
| `APPROVED` | Approved | No |
| `REJECTED` | Rejected | No (shows customer-safe reason) |
| `COMPLETED` | Completed | No |

- **Idempotent Submission:** `POST /api/applications/:id/submit` requires an `Idempotency-Key` header. If the same key was already processed for the application, it returns the existing submission confirmation without duplicating consent records, notifications, or status history entries.

---

## 9. REST API Contract Overview

| Domain | Method & Path | Purpose |
| --- | --- | --- |
| **Config** | `GET /api/config/constitutions` | Constitution rules, field requirements, document checklists & declaration text |
| **Auth** | `POST /api/auth/otp/request` | Request email & mobile OTPs (rate-limited) |
| | `POST /api/auth/otp/verify` | Verify OTPs, register/login, issue HttpOnly JWT cookie |
| | `POST /api/auth/recovery/request` | Safe non-enumerating account recovery OTP |
| | `POST /api/auth/recovery/verify` | Verify recovery OTP and restore session |
| | `GET /api/auth/me` | Current authenticated customer profile |
| | `POST /api/auth/logout` | Clear session cookie |
| **Applications** | `GET /api/applications` | Paginated list of customer's own applications |
| | `POST /api/applications` | Create new draft application & generate unique reference |
| | `GET /api/applications/:id` | Full consolidated application view (business, people, signatories, ownership, docs, review readiness) |
| | `PUT /api/applications/:id/business` | Save business profile (Step 1) |
| | `PUT /api/applications/:id/addresses` | Save registered, communication & operating addresses (Step 2) |
| | `PUT /api/applications/:id/people` | Replace/save directors, promoters, partners, proprietors (Step 3) |
| | `PUT /api/applications/:id/signatories` | Replace/save authorized signatories (Step 4) |
| | `PUT /api/applications/:id/ownership` | Replace/save shareholding & beneficial ownership (Step 5) |
| | `GET /api/applications/:id/review` | Server-side completeness check, missing fields & outstanding docs |
| | `POST /api/applications/:id/submit` | Record declaration consent & idempotently submit application |
| **Documents** | `GET /api/applications/:id/documents` | Dynamic checklist merged with uploaded documents |
| | `POST /api/applications/:id/documents` | Upload or replace a document (Cloudinary / local vault) |
| | `GET /api/applications/:id/documents/:docId/access` | Generate short-lived signed preview/download URL |
| | `DELETE /api/applications/:id/documents/:docId` | Remove document before submission |
| **Tracking** | `GET /api/applications/:id/tracking` | Customer-facing status, timeline, open action requests & notifications |
| | `POST /api/applications/:id/requests/:reqId/respond` | Submit customer response / resubmission for an Action Required request |
