# F1 Analysis

Formula 1 race calendar, interactive 3D circuit viewer, constructor & driver analytics, and ML-powered lap time & race outcome predictions.

- **Frontend:** Next.js App Router (Vercel)
- **Database:** Supabase PostgreSQL (`users` and `bookmarks`)
- **ML API:** Python FastAPI service (`ml/`, deployed on Render)

---

## 1. Create a Supabase Project & Apply SQL Migrations

1. Create a new project in [Supabase](https://supabase.com/).
2. Open **SQL Editor** in your Supabase dashboard (or use the Supabase CLI).
3. Run the migration file in [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql) to create:
   - `public.users` (UUID primary key, lowercase unique email index, nullable `password_hash` for Google OAuth accounts, `role` check constraint, `provider` check constraint, `updated_at` trigger)
   - `public.bookmarks` (UUID primary key, `user_id` foreign key with `ON DELETE CASCADE`, unique constraint on `(user_id, year, round)`)
   - `public.increment_predictions_count(uuid)` RPC function
   - Row Level Security enabled on both tables (all database access goes through the server-only `service_role` client).
4. In **Project Settings → API**, copy:
   - **Project URL** → `SUPABASE_URL`
   - **service_role** secret key → `SUPABASE_SERVICE_ROLE_KEY` (never expose this to browser code or `NEXT_PUBLIC_*` variables).

---

## 2. Configure Google OAuth

1. Open [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → OAuth consent screen**.
   - Configure the consent screen (`openid`, `email`, `profile` scopes) and publish the app (or add test users while in Testing mode).
2. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID** (**Web application**).
3. Add **Authorized JavaScript origins**:
   - `https://f1-analysis-mu.vercel.app`
   - `http://localhost:3000` (for local development)
4. Add **Authorized redirect URIs**:
   - `https://f1-analysis-mu.vercel.app/api/auth/google/callback`
   - `http://localhost:3000/api/auth/google/callback` (for local development)
5. Copy the **Client ID** (`GOOGLE_CLIENT_ID`) and **Client Secret** (`GOOGLE_CLIENT_SECRET`).

---

## 3. Running Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in your values:
   ```bash
   cp .env.example .env.local
   ```
   Required local variables:
   - `APP_URL=http://localhost:3000`
   - `AUTH_SECRET=<random-32+-char-string>`
   - `SUPABASE_URL=<your-supabase-project-url>`
   - `SUPABASE_SERVICE_ROLE_KEY=<your-supabase-service-role-key>`
   - `ML_API_URL=http://127.0.0.1:8000` (or `https://f1-analysis-ml.onrender.com`)
   - `ADMIN_EMAIL=<admin-email>`
   - `ADMIN_DEFAULT_PASS=<admin-password>`
   - `ADMIN_NAME=Admin`
   - Optional: `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`
3. Start the Next.js development server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

---

## 4. Deploying to Vercel

In **Vercel → Project Settings → Environment Variables**, configure:

| Variable | Value / Notes |
| --- | --- |
| `APP_URL` | `https://f1-analysis-mu.vercel.app` (no trailing slash) |
| `AUTH_SECRET` | Long random secret (32+ chars; required in production) |
| `SUPABASE_URL` | Your Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Your Supabase `service_role` key (server-only) |
| `GOOGLE_CLIENT_ID` | Google OAuth Client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth Client Secret |
| `ML_API_URL` | `https://f1-analysis-ml.onrender.com` |
| `ADMIN_EMAIL` | Administrator email address |
| `ADMIN_DEFAULT_PASS` | Initial administrator password |
| `ADMIN_NAME` | `Admin` (or display name) |

> **Note on Admin Parameter Editor:** Reading `ml/data/*.csv` works on Vercel, but writing CSV files to `ml/data/` is blocked on Vercel's read-only serverless filesystem (`501`). Update ML CSV overrides directly in the repository or on the Render ML service.

---

## 5. Administrator Initialization & Password Reset

- **First-time initialization:** When `ADMIN_EMAIL` and `ADMIN_DEFAULT_PASS` are set, the first login, OAuth callback, or admin user fetch idempotently creates the admin user in Supabase (with a scrypt password hash) or promotes an existing matching account to `admin` without duplicating rows or overwriting an existing password.
- **Resetting the admin password:** Never reset passwords automatically on deploy. To rotate the admin password explicitly, run `resetConfiguredAdminPassword(newPassword)` from `lib/auth.ts` in a one-off server script with `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `ADMIN_EMAIL` loaded, or update `password_hash` directly in Supabase.

---

## 6. Testing

Run the automated test suite, linter, and production build:

```bash
npm test
npm run lint
npm run build
```
