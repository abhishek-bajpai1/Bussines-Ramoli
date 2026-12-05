# Ramoli Dealers Private Limited — Business Customer Onboarding Portal

Customer-facing Business Onboarding Portal (India) built with **Next.js (App Router, TypeScript, Tailwind CSS)**, **Node.js / Express (TypeScript)**, **MongoDB (Mongoose)**, and **Cloudinary (Authenticated Asset Storage)**.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the complete system architecture, data model (all 10 PRD collections), security controls, and REST API contract.

---

## Quick Start

### 1. Start the Backend API (Port 5000)

```bash
cd backend
npm install
npm run dev
```

- All environment keys for both backend and frontend are maintained in a single root `.env` file (`MONGODB_URI`, `JWT_SECRET`, `CLOUDINARY_*`, `NEXT_PUBLIC_API_BASE_URL`).
- When Cloudinary keys are omitted in local development, documents are securely stored in a private local vault (`backend/.local_vault/`) and served via short-lived HMAC-signed URLs.
- In development mode (`NODE_ENV=development`), OTP codes are logged to the backend console and surfaced in a dev helper banner on the sign-in screen.

### 2. Start the Next.js Frontend (Port 3000)

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.
