# FilePilot — Secure Document Management System

A full-stack web application for secure, role-based document management with two-factor authentication, file encryption, and comprehensive audit logging.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Backend Setup](#backend-setup)
  - [Frontend Setup](#frontend-setup)
- [Environment Variables](#environment-variables)
- [User Roles](#user-roles)
- [Authentication Flow](#authentication-flow)
- [API Overview](#api-overview)
- [Security Features](#security-features)

---

## Features

- **Document Management** — Upload, version, categorize, and organize documents in hierarchical folders
- **Role-Based Access Control** — Three roles: Engineer, Manager, Admin with scoped permissions
- **Two-Factor Authentication** — Email OTP or TOTP (Google Authenticator / Authy)
- **Single-Session Enforcement** — Only one active session per user at a time
- **File Encryption at Rest** — Fernet symmetric encryption for all stored files
- **Document Versioning** — Full version history with download access to any previous version
- **Document Reservation** — Check-out/check-in system to prevent concurrent edits
- **Folder Sharing** — Share folders with other users at view or edit permission level
- **PIN-Protected Folders** — Optional PIN lock on sensitive folders
- **Audit Logging** — Immutable audit trail for all user and document actions
- **Reports & Export** — Activity reports and CSV audit log exports (Manager/Admin)
- **Global Search** — Search documents across all accessible folders
- **GDPR Compliance** — Personal data export and account self-deletion
- **Rate Limiting** — Per-IP and per-user request throttling

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Django 6.0.1 + Django REST Framework 3.16.1 |
| Authentication | JWT (SimpleJWT) + PyOTP (TOTP) |
| Encryption | Python `cryptography` (Fernet) |
| Database | SQLite3 (dev) — PostgreSQL recommended for production |
| Frontend | React 19 + React Router 7 |
| HTTP Client | Axios |
| Styling | CSS custom properties (no external UI library) |

---

## Project Structure

```
SDMS/
├── backend/
│   ├── config/          # Django settings, URLs, WSGI/ASGI
│   ├── core/            # Main app: models, views, serializers, middleware
│   ├── media/           # Uploaded files (git-ignored)
│   ├── .env             # Local environment variables (git-ignored)
│   ├── .env.example     # Environment variable template
│   ├── manage.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/         # Axios client with token refresh interceptor
│   │   ├── components/  # Reusable UI components
│   │   ├── pages/       # Route-level page components
│   │   └── utils/
│   ├── public/
│   └── package.json
└── .gitignore
```

---

## Getting Started

### Prerequisites

- Python 3.10+
- Node.js 18+
- npm or yarn

### Backend Setup

```bash
cd backend

# Create and activate virtual environment
python -m venv .venv
.venv\Scripts\activate        # Windows
# source .venv/bin/activate   # macOS/Linux

# Install dependencies
pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env with your values (see Environment Variables section)

# Run migrations
python manage.py migrate

# Create a superuser (admin account)
python manage.py createsuperuser

# Start the development server
python manage.py runserver
```

The API will be available at `http://127.0.0.1:8000`.

### Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start the development server
npm start
```

The app will be available at `http://localhost:3000`.

---

## Environment Variables

Copy `backend/.env.example` to `backend/.env` and fill in the values:

```env
# Django
SECRET_KEY=your-secret-key-here
DEBUG=True
ALLOWED_HOSTS=localhost,127.0.0.1

# Frontend URL (used for CORS and email links)
FRONTEND_URL=http://localhost:3000

# File encryption at rest (generate with: python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())")
ENCRYPTION_KEY=your-fernet-key-here

# Email — console backend prints OTPs to the terminal in development
EMAIL_BACKEND=django.core.mail.backends.console.EmailBackend
DEFAULT_FROM_EMAIL=FilePilot <noreply@filepilot.local>

# Production SMTP (uncomment and configure for production)
# EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend
# EMAIL_HOST=smtp.yourprovider.com
# EMAIL_PORT=587
# EMAIL_USE_TLS=True
# EMAIL_HOST_USER=you@yourdomain.com
# EMAIL_HOST_PASSWORD=yourpassword
```

---

## User Roles

| Role | Capabilities |
|---|---|
| **Engineer** | Upload, view, download, reserve, and comment on documents; manage own folders |
| **Manager** | All Engineer permissions + access to activity reports and audit logs |
| **Admin** | All Manager permissions + user management (create, activate/deactivate, role changes) |

---

## Demo Credentials

All demo accounts use the password: `Demo1234!` and bypass MFA (no OTP required).

Run `python manage.py seed_demo` inside `backend/` to create them.

| Email | Role |
|---|---|
| `demo_admin@filepilot.local` | Admin |
| `alice_mgr@filepilot.local` | Manager |
| `bob_eng@filepilot.local` | Engineer |
| `carol_eng@filepilot.local` | Engineer |

---

## Authentication Flow

### Email OTP (default)

1. Enter email and password on the login screen
2. The backend generates a 6-digit code and "sends" it — in development it **prints to the Django terminal** (console email backend)
3. Copy the code from the terminal and enter it on the verification screen
4. A JWT access token (30 min) and refresh token (1 day) are issued

**Finding the OTP in development:**

Look for this block in the terminal where `python manage.py runserver` is running:

```
Content-Type: text/plain; charset="utf-8"
Subject: FilePilot — Your login OTP
...
Your one-time login code is:

  123456

This code expires in 10 minutes.
```

### Authenticator App / TOTP (recommended for regular use)

Users can replace email OTP with a phone-based authenticator app (Google Authenticator, Authy, etc.):

1. Log in and go to **Settings → Two-Factor Authentication**
2. Click **Enable Authenticator App**
3. Scan the QR code with your authenticator app
4. Enter the 6-digit code shown by the app to confirm
5. From now on, login will ask for a code from the app instead of emailing one

To disable TOTP, go to Settings → Two-Factor Authentication → **Disable Authenticator App** and confirm with a current code from the app.

### Demo accounts

Demo accounts (`skip_mfa=True`) skip MFA entirely — no OTP or authenticator code needed.

### Token lifecycle

- Access token: 30 min, auto-refreshed by the frontend
- Refresh token: 1 day
- Single-session enforcement: logging in from a new device invalidates all previous sessions

---

## API Overview

| Group | Base Path |
|---|---|
| Authentication | `/api/auth/` |
| Current User | `/api/me/` |
| Documents | `/api/documents/` |
| Folders | `/api/folders/` |
| Search | `/api/search/` |
| Reports | `/api/reports/` |
| Admin | `/api/admin/` |
| Health | `/api/health/` |

Full endpoint details are available in the source at `backend/config/urls.py` and `backend/core/views.py`.

---

## Security Features

| Feature | Details |
|---|---|
| JWT authentication | Access token: 30 min / Refresh token: 1 day |
| Single-session enforcement | JTI tracking invalidates previous tokens on new login |
| File encryption | Fernet symmetric encryption for all files at rest |
| Rate limiting | Login: 5/15 min · OTP: 5/10 min · Upload: 20/hr · API: 300/min |
| Allowed file types | `.pdf`, `.doc`, `.docx`, `.xls`, `.xlsx`, `.jpg`, `.jpeg`, `.png` |
| Max file size | 10 MB |
| Folder PIN protection | Bcrypt-hashed folder PINs |
| Audit logging | All actions logged with timestamp, user, IP, and resource |
| GDPR | Data export (`/api/me/export/`) and account deletion (`/api/me/delete/`) |
