# SVN Public School (Suras) — Smart Website & Office Automation Portal

A full-stack school website and office automation system built with **React + Vite + Tailwind CSS**, **Node.js + Express**, **SQLite (`node:sqlite`)**, and **PDFKit**.

## Core Features

1. **Online Admissions + Instant WhatsApp Confirmation** (`/api/admissions`)
   - Sequential Application Numbers (`SVN-0147`, `SVN-0148`, …) + instant WhatsApp confirmation + 1-click **Enroll Now**.
2. **Students Directory** (`/api/students`)
   - Add, edit, and search students across Nursery–Class 10, configure monthly fees, and message parents directly on WhatsApp.
3. **Automated Fees, Daily Scheduler, UPI QR & PDF Receipts** (`/api/fees`)
   - Generate fees for a single student, entire class, or all students.
   - Daily automatic due-date reminder scheduler (`scheduler.js`) with anti-spam cooldown & holiday guard.
   - Live UPI QR codes + `upi://pay` links + instant official **PDF Fee Receipts** (`/api/fees/:id/receipt.pdf`).
4. **Absent-Only Attendance + Holiday Calendar Guard** (`/api/attendance`, `/api/holidays`)
   - Teachers enter **only absent students** (by Roll No or quick tap) and parents receive automated WhatsApp alerts immediately.
   - **Automatic Sunday Off** + Festival/Vacation Holiday Calendar automatically pauses absentee alerts on holidays.
5. **Instant Result Lookup & Report Card PDF** (`/api/results`)
   - Roll-number lookup (e.g. `1042`) + official **Report Card PDF** download (`/api/results/:rollNo/report-card.pdf`).
6. **1-Click School Notice Broadcaster & In-App Settings** (`/api/notices`, `/api/settings`)
   - Configure school UPI ID (`upi_vpa`), Meta WhatsApp Cloud API keys, template mode, and daily reminder schedule directly from the **UPI & WA** tab.

---

## Running Locally (Node 22.13+ / Node 24+)

```bash
# Install all dependencies (root, server, client)
npm run install:all

# Start dev servers (API :4000 + Vite :5173 on --host)
npm run dev

# Or build & serve production bundle on :4000
npm run build
npm start
```

---

## Deploying Live (Free / Low-Cost Options)

### Option 1: Render.com (Recommended — `render.yaml` included)
1. Push this repo to GitHub.
2. Open [dashboard.render.com](https://dashboard.render.com) → **New + → Web Service** (or **Blueprint**) and select `SVN_PUBLIC_SCHOOL`.
3. Render automatically reads `render.yaml`:
   - **Build Command**: `npm run build:deploy`
   - **Start Command**: `npm start`
   - **Environment**: `NODE_VERSION=24.2.0`
4. *(Optional for permanent SQLite storage across redeploys)* Attach a Render Persistent Disk at `/var/data` and add env var `DATA_DIR=/var/data`.

### Option 2: Railway.app
1. Connect your GitHub repo on [railway.app](https://railway.app).
2. Set **Build Command**: `npm run build:deploy` and **Start Command**: `npm start`.
3. Attach a Volume at `/data` and set env var `DATA_DIR=/data`.

### Option 3: VPS (Ubuntu / Hostinger / DigitalOcean)
```bash
git clone https://github.com/nareshkumarregar89-bit/SVN_PUBLIC_SCHOOL.git
cd SVN_PUBLIC_SCHOOL
npm run build:deploy
npm install -g pm2
pm2 start server/src/index.js --name svn-school
pm2 save
```
Point your domain (`svnpublic.school`) via Nginx reverse proxy to `http://127.0.0.1:4000` with Certbot SSL.
