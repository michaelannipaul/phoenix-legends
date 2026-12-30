<div align="center">

# 🐦‍🔥 PHOENIX LEGENDS
### **Competitive Esports Arena • EA Sports FC 27 & Konami eFootball (PES)**

[![Live Arena](https://img.shields.io/badge/LIVE_ARENA-phoenix--legends.vercel.app-ff5500?style=for-the-badge&logo=vercel&logoColor=white)](https://phoenix-legends.vercel.app)
[![Backend API](https://img.shields.io/badge/API_ENGINE-FastAPI_0.141-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://phoenix-legends.onrender.com/health)
[![Next.js](https://img.shields.io/badge/FRONTEND-Next.js_16.4_Turbopack-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![PostgreSQL](https://img.shields.io/badge/DATABASE-PostgreSQL_&_SQLAlchemy_2.1-336791?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![WebSockets](https://img.shields.io/badge/REALTIME-WebSocket_Auction_Floor-f59e0b?style=for-the-badge&logo=socketdotio&logoColor=white)](#%EF%B8%8F-system-architecture)
[![Gemini AI](https://img.shields.io/badge/AI_COACH-Google_Gemini_2.5-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![License: MIT](https://img.shields.io/badge/LICENSE-MIT-22c55e?style=for-the-badge)](LICENSE)

<br/>

> **Built for clutch 90th-minute winners, tactical masterminds, and franchise auction wars.**  
> Full-stack tournament orchestration, real-time IPL-style player drafts, QR payment verification, and AI tactical support — engineered for zero-downtime live competition.

<br/>

[🌐 Enter Live Arena](https://phoenix-legends.vercel.app) • [💬 Join Phoenix Legends Family](https://chat.whatsapp.com/DQgzvc9mQXCF1j6bhAUOAw?s=qt&p=a&mlu=4&ilr=4) • [📸 @PHOENIXLEGENDS_FC](https://www.instagram.com/phoenixlegends_fc?rpxt=anJqeXgwa3E1Nmhk)

</div>

---

## 🏟️ Arena Feature Matrix

| Module | What It Powers |
| :--- | :--- |
| **🎮 Flagship Disciplines** | **EA Sports FC 27** (Console & Mobile) • **Konami eFootball (PES)** |
| **⚔️ Competition Formats** | **1v1 Solo** • **Co-op / Squads (2v2, 3v3+)** • **IPL-Style Live Auction Draft** |
| **🏆 Tournament Engines** | **Knockout** (Single-Leg & Home/Away) • **Group Stage** • **Round Robin** with live automated standings & bracket progression |
| **🔨 Live Auction Floor** | Server-authoritative WebSocket room (`30s` opening-bid auto-unsold, `60s` bid-gap auto-sold), Boss Admin gavel controls, live franchise purses, & real-time **Sold Players** feed |
| **📱 QR Payment & Proof** | Built-in UPI QR + Recipient display, mandatory **Payment Screenshot** upload (PNG/JPG/WEBP, max 5 MB), optional UTR tracking, & Admin approval gate before roster access |
| **📜 Rules & PDF Rulebooks** | Custom tournament descriptions, match regulations, & persistent in-DB **PDF Rulebooks** (view inline or download, up to 10 MB) |
| **🤖 Gemini 2.5 AI Coach** | Real-time tactical advice for FC 27 & eFootball meta, rules Q&A, match recaps, & automatic escalation to Admin Support Tickets |
| **👑 Command HQ & RBAC** | Live-DB role verification (`boss_admin`, `admin`, `executive`, `player`) with instant privilege sync & Boss Admin staff promotion/demotion |

---

## 🏛️ System Architecture

```mermaid
flowchart LR
    Player["🎮 Player / Captain / Admin<br/>(Next.js 16 + Tailwind)"] -->|HTTPS + JWT Bearer| API["⚡ FastAPI Core<br/>(Render Cloud)"]
    Player <-->|WSS Heartbeat + State Sync| WS["🔨 Asyncio WebSocket Hub<br/>(Auction Floor & Arena Chat)"]
    API --> DB[("🗄️ PostgreSQL / SQLite<br/>(Deferred BLOBs & Live RBAC)")]
    WS --> DB
    API -->|BackgroundTasks| Brevo["📧 Brevo HTTP API<br/>(6-Digit OTP Dispatch)"]
    API -->|Tactics & Recaps| Gemini["🤖 Google Gemini 2.5"]
```

---

## 🛡️ Production Security & Scale Hardening

- **Live Database RBAC:** Every privileged route (`require_boss_admin`, `require_admin`, `require_executive`) verifies the user's current role directly against PostgreSQL on every request — demoted users lose access immediately.
- **OTP & Auth Shield:**
  - 6-digit email OTP verification dispatched asynchronously via Brevo (`BackgroundTasks`).
  - 5-attempt OTP brute-force lockout (`429 Too Many Requests`).
  - Proxy-aware SlowAPI rate limiting (`CF-Connecting-IP` → `X-Forwarded-For` → `X-Real-IP`) so users behind reverse proxies each get isolated buckets.
  - Non-blocking `bcrypt` password checks offloaded via `run_in_threadpool` to keep WebSockets responsive during traffic spikes.
- **Dossier & PII Privacy:** Public rosters expose only IGN & Gamer Tag; WhatsApp numbers, emails, and payment screenshots are strictly gated behind `require_admin` (and owner-only screenshot preview).
- **Zero-Data-Loss Migrations:** Startup `inspect(engine)` schema migration safely adds new columns (`BYTEA`/`BLOB`, `JSON`, `TEXT`) to existing production tables without dropping data.

---

## 🗂️ Repository Blueprint

```text
Phoenix Legends/
├── backend/
│   ├── app/
│   │   ├── api/v1/          # Auth, Tournaments, Auction WS, Matches, Chat, Settings
│   │   ├── core/            # Config, Security (JWT/Bcrypt), Proxy Limiter, Brevo Email
│   │   ├── db/              # SQLAlchemy Engine (pool_pre_ping) & Session lifecycle
│   │   ├── models/          # User, Tournament, Registration, AuctionFranchise, Match, Settings
│   │   ├── schemas/         # Pydantic v2 request/response contracts
│   │   └── main.py          # FastAPI entrypoint, CORS, GZip, startup migrations, Boss HQ APIs
│   ├── tests/               # 52 automated pytest specs (Auth, OTP, Auction WS, QR, Rules/PDF)
│   └── requirements.txt     # Lean 19-package production dependency list
├── frontend/
│   ├── public/              # Static assets & cropped official Payment QR
│   └── src/
│       ├── app/             # Next.js App Router pages (/tournaments, /live-auction, /admin, /boss-admin)
│       ├── components/      # Auction UI, QRPaymentSection, AdminDashboard, SuperAdminPanel, ArenaChat
│       ├── context/         # AuthContext with live /me role sync
│       └── lib/             # Axios apiClient & typed domain helpers
└── run.py                   # Local Uvicorn runner
```

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js `16.4.6` (Turbopack), React `19`, TypeScript, Tailwind CSS, Axios, Lucide Icons |
| **Backend** | FastAPI `0.141`, Uvicorn, SQLAlchemy `2.1`, Pydantic `v2`, SlowAPI, PyJWT, Bcrypt |
| **Database** | PostgreSQL (Render Production) • SQLite (Local Development) |
| **Realtime & AI** | FastAPI Native WebSockets (`asyncio` timer tasks), Google Gemini `2.5` (`google-generativeai`) |

---

## 🚀 Quick Start (Local Development)

### 1. Backend (FastAPI)

```powershell
# Activate virtual environment
.venv\Scripts\activate            # Windows
# source .venv/bin/activate        # Linux / macOS

# Install dependencies
pip install -r backend/requirements.txt

# Launch API server
python run.py
```

### 2. Frontend (Next.js)

```powershell
cd frontend
npm install
npm run dev
```

- **Frontend:** `http://localhost:3000`
- **Backend API:** `http://127.0.0.1:8000`
- **Backend Architecture Guide:** [backend/README.md](backend/README.md)

---

## 🧪 Running Tests & Production Build

```powershell
# Backend full suite (52 tests: Auth, OTP, RBAC, Auction WS, QR Payments, Rules/PDF)
set PYTHONPATH=backend
.venv\Scripts\python.exe -m pytest backend/tests -v

# Frontend TypeScript check & production build
cd frontend
npm run build
```

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

<div align="center">

### 🐦‍🔥 Rise From The Ashes. Own The Pitch.

**Phoenix Legends Esports Federation**  
[🌐 Live Platform](https://phoenix-legends.vercel.app) • [💬 WhatsApp Community](https://chat.whatsapp.com/DQgzvc9mQXCF1j6bhAUOAw?s=qt&p=a&mlu=4&ilr=4) • [📸 Instagram](https://www.instagram.com/phoenixlegends_fc?rpxt=anJqeXgwa3E1Nmhk)

</div>
