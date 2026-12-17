# Resume & Bio-data Website

A responsive, full-stack personal Resume & Bio-data Website built with HTML5, CSS3, JavaScript, jQuery, Node.js, Express.js, and Supabase PostgreSQL.

## Technology Stack

- **Frontend:** HTML5, CSS3, JavaScript, jQuery
- **Backend:** Node.js, Express.js
- **Database:** Supabase PostgreSQL (`pg`)
- **Local server:** Express serves the frontend and REST API on `http://localhost:5000`

## Project Structure

```text
resume-biodata-website/
├── frontend/
│   ├── index.html
│   ├── about.html
│   ├── education.html
│   ├── skills.html
│   ├── experience.html
│   ├── contact.html
│   ├── admin.html
│   ├── css/
│   │   ├── style.css
│   │   ├── responsive.css
│   │   └── admin.css
│   ├── js/
│   │   ├── main.js
│   │   ├── validation.js
│   │   ├── api.js
│   │   └── admin.js
│   └── assets/
│       ├── images/
│       └── documents/
├── backend/
│   ├── server.js
│   ├── package.json
│   ├── config/
│   │   └── database.js
│   ├── routes/
│   │   ├── personalInfo.js
│   │   ├── education.js
│   │   ├── certifications.js
│   │   ├── skills.js
│   │   ├── projects.js
│   │   ├── experience.js
│   │   ├── socialLinks.js
│   │   ├── contact.js
│   │   └── admin.js
│   └── utils/
│       └── apiHelpers.js
├── database_schema.sql
├── .gitignore
└── README.md
```

## Prerequisites

- Node.js (v18 or higher recommended) and npm
- A Supabase PostgreSQL database
- A modern web browser

## Local Setup

### 1. Configure the backend

```bash
cd backend
npm install
```

Create `backend/.env` from `backend/.env.example` and set `DATABASE_URL` to your Supabase PostgreSQL connection string. Optionally set `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `ADMIN_SESSION_SECRET`.

### 2. Start the server

```bash
cd backend
npm start
```

For auto-restart during development:

```bash
npm run dev
```

The Express server serves both the API and the frontend at `http://localhost:5000`.

### 3. Verify

- Home page: `http://localhost:5000/`
- Health check: `http://localhost:5000/api/health`
- Database health: `http://localhost:5000/api/db-health`
- Admin dashboard: `http://localhost:5000/admin.html`

Default admin login (used when `ADMIN_USERNAME` / `ADMIN_PASSWORD` are not set in `backend/.env`):

- Username: `admin`
- Password: `admin123`

Change these values in `backend/.env` before sharing or deploying the site.

## REST API Endpoints

| Resource | Endpoints |
| --- | --- |
| Personal info | `GET/POST/PUT /api/personal-info` (DELETE disabled by design) |
| Education | `GET/POST/PUT/DELETE /api/education` |
| Certifications | `GET/POST/PUT/DELETE /api/certifications` |
| Skills | `GET/POST/PUT/DELETE /api/skills` |
| Projects | `GET/POST/PUT/DELETE /api/projects` |
| Experience | `GET/POST/PUT/DELETE /api/experience` |
| Social links | `GET/POST/PUT/DELETE /api/social-links` |
| Contact messages | `POST /api/contact` |
| Admin auth | `POST /api/admin/login`, `GET /api/admin/session`, `POST /api/admin/logout` |

List endpoints support an optional `person_id` UUID filter; skills and projects also support `category`.

## Frontend Pages

- `index.html` – Home / profile overview
- `about.html` – Bio-data and personal summary
- `education.html` – Academic timeline and achievements
- `skills.html` – Skills grouped by category plus project portfolio with category filters
- `experience.html` – Experience timeline, certifications, and highlights
- `contact.html` – Contact details, social links, and validated contact form
- `admin.html` – Admin login and dashboard for creating, editing, and deleting records through the REST API

## Database

The schema in `database_schema.sql` defines `personal_info`, `education`, `certifications`, `skills`, `projects`, `experience`, and `social_links`; the existing `contact_messages` table is preserved. The admin dashboard creates the primary `personal_info` record first and automatically links all child records to its real `person_id`.
