# CiviTrack 🏙️

Report local civic issues in **Bhopal** (potholes, garbage, broken street lights, water leaks) and track them until they're fixed.

**Stack:** Next.js 16 (App Router, TypeScript) · Tailwind CSS · Supabase (Postgres, Auth, Storage) · Leaflet + OpenStreetMap

---

## 📸 Project Screenshots

### Home Page
![CiviTrack Home Page](public/screenshots/homepage.png.png)

### Citizen Dashboard
![CiviTrack Citizen Dashboard](public/screenshots/citizen.png.png)

### Officer Dashboard
![CiviTrack Officer Dashboard](public/screenshots/officer.png.png)

### Admin Dashboard
![CiviTrack Admin Dashboard](public/screenshots/admin.png.png)

### Bhopal Operations Map
![CiviTrack Bhopal Operations Map](public/screenshots/gsi-map.png.png)

### Analytics Dashboard
![CiviTrack Analytics Dashboard](public/screenshots/analytic.png.png)

### SLA Management
![CiviTrack SLA Management](public/screenshots/sla.png.png)

---

## 🚀 Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Create a free Supabase project

1. Go to <https://supabase.com> → **Sign in** → **New project**.
2. Name: `civitrack`. Pick a strong database password (save it somewhere).
3. Region: **South Asia (Mumbai)** for the lowest latency from Bhopal.
4. Wait about 2 minutes for the project to finish provisioning.

### 3. Run the database scripts

In the Supabase dashboard, open **SQL Editor → New query**, paste each file's contents and click **Run**, in this order:

| # | File | What it does |
|---|------|--------------|
| 1 | [`supabase/migrations/0001_schema.sql`](supabase/migrations/0001_schema.sql) | Tables, triggers, Row Level Security, stats view, `issue-photos` storage bucket |
| 2 | [`supabase/migrations/0002_lookup_data.sql`](supabase/migrations/0002_lookup_data.sql) | BMC departments + issue categories |

> Run each file once only. Re-running `0001` on the same project fails because the tables already exist.

### 4. Connect the app

1. In Supabase, open **Project Settings → API** (or click **Connect** at the top).
2. Copy `.env.example` to `.env.local`:
   ```bash
   copy .env.example .env.local
   ```
3. Fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the **anon** / **publishable** key, never the `service_role` / secret key).

### 5. Configure auth (recommended for development)

**Authentication → Sign In / Providers → Email**: turn **off** "Confirm email" so you can log in right after signing up during development. Turn it back on before going live.

**Authentication → URL Configuration**: set Site URL to `http://localhost:3000`.

### 6. Start the app

```bash
npm run dev
```

Open <http://localhost:3000>.

### 7. Make yourself an admin

1. Sign up in the app with your email.
2. In Supabase **SQL Editor**, run:
   ```sql
   update public.profiles
   set role = 'admin'
   where id = (select id from auth.users where email = 'you@example.com');
   ```
3. Log out and back in. You now have access to `/admin`.

### 8. (Optional) Load Bhopal demo data

Once at least one user exists, run [`supabase/seed_demo.sql`](supabase/seed_demo.sql) in the SQL Editor. It adds 18 sample issues across MP Nagar, Arera Colony, New Market, Kolar Road, BHEL, Lalghati and other localities, each with a realistic status timeline.

To remove them later:
```sql
delete from public.issues where title like '[Demo]%';
```

---

## 🗂️ Database overview

| Table | Purpose |
|-------|---------|
| `profiles` | One row per user (`role` = `citizen` or `admin`), created automatically on sign-up |
| `departments` | BMC departments (Roads & PWD, Sanitation, Street Lighting, ...) |
| `categories` | Issue types, each with a default department, icon and map color |
| `issues` | The reports: location, photo, status, priority, upvote/comment counts |
| `status_history` | Timeline of every status change (written automatically by a trigger) |
| `comments`, `upvotes` | Citizen engagement |
| `issue_stats` (view) | Total / open / resolved counts and average resolution time |

**Security rules (enforced in the database):**
- Anyone can view issues, comments and the timeline.
- Logged-in users can report issues, comment and upvote.
- Reporters can edit or delete their issue only while it is still `reported`.
- Only admins can change status, priority, department or the resolution.
- Photos are uploaded to `issue-photos/<user-id>/...` (max 5 MB; JPEG, PNG or WebP).

Admins change status with a note through an RPC:
```ts
await supabase.rpc("update_issue_status", {
  p_issue_id: id,
  p_status: "in_progress",
  p_note: "Field team dispatched",
});
```

---

## 📁 Project structure

```
civitrack/
├── app/                  # Next.js routes
├── lib/supabase/         # browser / server / proxy Supabase clients
├── proxy.ts              # session refresh + protects /issues/new, /me, /admin
├── supabase/
│   ├── migrations/       # 0001_schema.sql, 0002_lookup_data.sql
│   └── seed_demo.sql     # optional Bhopal demo data
└── .env.example
```
