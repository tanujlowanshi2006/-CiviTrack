🌐 **Live Demo:** https://civi-track-green.vercel.app/
# 🏙️ CiviTrack — Smart City Civic Complaint Management Platform

**Report. Track. Resolve. Build Better Cities.**

CiviTrack is a smart civic complaint management platform designed to improve communication between citizens and municipal authorities. It enables citizens to report local civic issues, track complaint progress, and stay informed while administrators and field officers manage and resolve reported problems.

Built with a focus on transparency, accountability, and efficient civic issue management, CiviTrack currently focuses on Bhopal, Madhya Pradesh.

---

## 📌 Table of Contents

- [Overview](#-overview)
- [Problem Statement](#-problem-statement)
- [Key Features](#-key-features)
- [User Roles](#-user-roles)
- [Technology Stack](#-technology-stack)
- [Application Modules](#-application-modules)
- [Security](#-security)
- [Database & Migrations](#-database--migrations)
- [Project Structure](#-project-structure)
- [Getting Started](#-getting-started)
- [Environment Variables](#-environment-variables)
- [Project Screenshots](#-project-screenshots)
- [Future Scope](#-future-scope)

---

## 🌍 Overview

Civic issues such as potholes, damaged roads, overflowing garbage, broken streetlights, drainage problems, and water leakage can negatively affect everyday life.

CiviTrack provides a centralized digital platform where citizens can report these problems with descriptions, photographs, and location details.

The platform supports complaint tracking, administrative management, officer assignments, status updates, and service-level monitoring.

### 🎯 Project Goals

- Make civic issue reporting accessible and simple.
- Improve transparency in complaint management.
- Help authorities organize and assign complaints.
- Track complaint resolution progress.
- Encourage citizen participation and accountability.

---

## 🚨 Problem Statement

Traditional civic complaint processes can involve fragmented communication, limited visibility into complaint status, and difficulty tracking accountability.

CiviTrack aims to address these challenges through a centralized platform that connects citizens, administrators, and field officers.

---

## ✨ Key Features

### 👤 Citizen Module
- Secure user authentication.
- Submit civic complaints with descriptions and photographs.
- Add complaint location using GPS and map selection.
- Track complaint status and resolution timeline.
- View complaint details and updates.
- Comment and upvote reported issues.
- Receive notifications.
- Provide feedback after issue resolution.
- Manage personal reports through the citizen dashboard.

### 🛠️ Admin Module
- Centralized administrative dashboard.
- View and manage reported complaints.
- Assign complaints to responsible officers.
- Manage officers and ward information.
- Monitor complaint status and priorities.
- Track SLA performance.
- View analytics and complaint statistics.
- Review citizen feedback.

### 👷 Officer Module
- Officer dashboard.
- View assigned complaints.
- Access complaint details and status history.
- Update complaint progress.
- Track assigned work.

### 🗺️ Map & Location
- Interactive Bhopal complaint map.
- Location-based complaint reporting.
- Map visualization using Leaflet and OpenStreetMap.
- Geographic context for reported civic issues.

### ⏱️ SLA & Notifications
- Complaint resolution monitoring.
- SLA tracking and administrative oversight.
- Automated SLA processing through a cron API route.
- Notifications for relevant complaint updates.

---

## 👥 User Roles

| Role | Responsibilities |
|---|---|
| Citizen | Report issues, track complaints, comment, upvote, and submit feedback. |
| Admin | Manage complaints, officers, wards, analytics, and SLA monitoring. |
| Officer | View assigned complaints and update their progress. |

---

## 💻 Technology Stack

| Category | Technologies |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript |
| Styling | Tailwind CSS |
| Backend | Next.js App Router, Server Actions, API Routes |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth |
| File Storage | Supabase Storage |
| Maps | Leaflet, React Leaflet, OpenStreetMap |
| Validation | Zod |
| Animations | Framer Motion |
| Icons | Lucide |

---

## 🧩 Application Modules

| Module | Route | Purpose |
|---|---|---|
| Home | `/` | Main landing page |
| Issues | `/issues` | Browse civic complaints |
| Map | `/map` | Visualize complaints geographically |
| New Complaint | `/issues/new` | Submit a civic complaint |
| Complaint Details | `/issues/[id]` | View complaint details and timeline |
| Citizen Dashboard | `/me` | Manage personal reports |
| Notifications | `/notifications` | View notifications |
| Admin Dashboard | `/admin` | Administrative overview |
| Admin Issues | `/admin/issues` | Manage and assign complaints |
| Officer Management | `/admin/officers` | Manage officers |
| Ward Management | `/admin/wards` | Manage wards |
| Analytics | `/admin/analytics` | View complaint analytics |
| SLA Management | `/admin/sla` | Monitor service-level performance |
| Officer Dashboard | `/officer` | Manage assigned work |

---

## 🔐 Security

Security and access control are important parts of CiviTrack.

Implemented security measures include:

- Supabase authentication.
- PostgreSQL Row Level Security (RLS).
- Role-based authorization for application modules.
- Restricted access to private complaint information.
- Secure handling of complaint images.
- Server-side input validation using Zod.
- UUID validation in relevant server actions.
- Safe redirect validation.
- Timing-safe cron authentication.
- Production demo-mode safeguards.
- Safer database error handling.

**Note:** Production security verification and deployment checks must be completed before public production release.

---

## 🗄️ Database & Migrations

CiviTrack uses Supabase PostgreSQL for storing application data.

The database includes modules for:

- User profiles and roles.
- Departments and complaint categories.
- Civic complaints and location details.
- Complaint status history.
- Comments and upvotes.
- Notifications and feedback.
- Officer assignments and SLA-related records.

### Database Setup

Database migrations are maintained in:

`supabase/migrations/`

Apply all migration files in filename order, including migrations `0001` through `0008`, using the appropriate migration workflow.

Do not run only the initial schema and lookup migrations; later migrations contain additional database changes and security updates.

---

## 📁 Project Structure

```text
civitrack/
│
├── app/
│   ├── admin/
│   ├── api/
│   ├── auth/
│   ├── issues/
│   ├── map/
│   ├── me/
│   ├── notifications/
│   └── officer/
│
├── components/
│   ├── admin/
│   ├── officer/
│   └── ...
│
├── lib/
│   ├── actions/
│   └── supabase/
│
├── supabase/
│   ├── migrations/
│   └── seed_demo.sql
│
├── public/
├── proxy.ts
├── .env.example
├── package.json
└── README.md
```

---

## ⚙️ Getting Started

### Prerequisites

Before running the project, install:

- Node.js (compatible with the project's Next.js requirements).
- npm.
- A Supabase account.
- Git.

### 1. Clone the Repository

```bash
git clone https://github.com/tanujlowanshi2006/-CiviTrack.git
cd -CiviTrack
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Create a Supabase Project

1. Visit [Supabase](https://supabase.com/).
2. Create a new project.
3. Select a suitable region.
4. Wait for the database to finish provisioning.

### 4. Configure Environment Variables

Create your local environment file:

```bash
copy .env.example .env.local
```

Add the required Supabase project URL and publishable/anon key using the variable names defined in `.env.example`.

**Important:** Never expose your Supabase service-role key, database password, or other secrets in public repositories.

### 5. Apply Database Migrations

Apply all SQL migration files from `supabase/migrations/` in their filename order using the project's migration workflow.

### 6. Configure Supabase Authentication

Configure the authentication providers and redirect URLs according to your local development environment.

For local development, use:

```text
http://localhost:3000
```

Review email confirmation and production authentication settings before deployment.

### 7. Start the Development Server

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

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

## 🚀 Future Scope

Potential future improvements include:

- AI-powered civic complaint categorization.
- Duplicate complaint detection.
- Advanced complaint analytics.
- Improved real-time notifications.
- Mobile application support.
- More intelligent complaint prioritization.
- Expansion to additional cities.

---

## 👨‍💻 Developer

Developed as an individual full-stack development project to explore modern web technologies, database security, role-based access control, and real-world civic problem solving.

**Project:** CiviTrack  
**Domain:** Smart City / Civic Technology  
**Location Focus:** Bhopal, Madhya Pradesh, India

---

## 📄 License

Add a license before allowing others to reuse or distribute this project. Until a license is added, all rights are reserved by the copyright holder.
