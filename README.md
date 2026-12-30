<div align="center">

# 🔥 PHOENIX LEGENDS
### **Competitive Esports Arena • EA Sports FC 27 & Konami eFootball (PES)**

[![Live Platform](https://img.shields.io/badge/LIVE_ARENA-phoenix--legends.vercel.app-ff5500?style=for-the-badge&logo=vercel&logoColor=white)](https://phoenix-legends.vercel.app)
[![API Status](https://img.shields.io/badge/API-FastAPI_0.141-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://phoenix-legends.onrender.com/health)
[![Next.js](https://img.shields.io/badge/Next.js-16.4_Turbopack-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-SQLAlchemy_2.1-336791?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Gemini AI](https://img.shields.io/badge/Gemini_2.5-AI_Assistant-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)

*Full-stack competitive tournament orchestration, IPL-style real-time player auctions, live WebSocket match rooms, QR payment verification, and AI-powered tactical support.*

</div>

---

## ⚡ Arena Highlights

| Discipline / System | Capabilities |
| :--- | :--- |
| **🎮 Supported Titles** | **EA Sports FC 27** (Console & Mobile) • **Konami eFootball (PES)** |
| **🏆 Competition Modes** | **1v1 Individual** • **Co-op / Team (2v2, 3v3+)** • **Live Auction Draft** |
| **📊 Bracket Engines** | **Knockout** (Single-Leg & Home/Away) • **Group Stage** • **Round Robin** |
| **🔨 Live Auction Floor** | Real-time WebSocket bidding, server-authoritative timers (`30s` opening / `60s` bid-gap), gavel strikes, franchise purses, & live Sold Players ticker |
| **📱 QR Payment & Proof** | Persistent UPI QR code + Recipient display, mandatory player screenshot upload (up to 5 MB), UTR reference, & Admin approval gate before roster entry |
| **📄 Rules & PDF Rulebooks** | Custom tournament descriptions, match regulations, & persistent downloadable PDF rulebooks (up to 10 MB) |
| **🤖 AI Arena Assistant** | **Gemini 2.5** esports assistant for FC 27 / eFootball tactics & rules, with automatic escalation to Admin Support Tickets |

---

## 🏛️ System Architecture

```mermaid
flowchart LR
    Client["Next.js 16 (App Router + Tailwind)"] -->|REST + JWT Bearer| API["FastAPI Backend (Render)"]
    Client <-->|WSS Live Auction & Arena Chat| WS["Asyncio WebSocket Managers"]
    API --> DB[("PostgreSQL / SQLite")]
    WS --> DB
    API -->|BackgroundTasks| Brevo["Brevo Email API (6-Digit OTP)"]
    API -->|AI Chat & Match Recaps| Gemini["Google Gemini 2.5"]
```

### Security & High-Traffic Hardening
- **Live DB RBAC:** Every privileged request (`boss_admin`, `admin`, `executive`) verifies the user's current database role rather than trusting stale JWT claims.
- **OTP & Auth Protection:** 6-digit email OTP verification via Brevo (`BackgroundTasks`), 5-attempt OTP brute-force lockout, proxy-aware SlowAPI rate limiting (`CF-Connecting-IP` / `X-Forwarded-For`), and non-blocking `bcrypt` verification via `run_in_threadpool`.
- **Dossier Privacy:** Public rosters expose only IGN/Game ID; WhatsApp contacts, emails, and payment proofs are strictly gated behind `require_admin`.
- **Zero-Data-Loss Startup Migrations:** Idempotent `ALTER TABLE` inspection on startup safely evolves live PostgreSQL schemas without dropping tables.

---

## 🛠️ Tech Stack

- **Frontend:** Next.js 16.4 (Turbopack), React 19, TypeScript, Tailwind CSS, Axios, Lucide Icons
- **Backend:** FastAPI, Uvicorn, SQLAlchemy 2.1, Pydantic v2, SlowAPI, PyJWT, Bcrypt
- **Database:** PostgreSQL (Production) / SQLite (Zero-config local dev)
- **Realtime & AI:** Native FastAPI WebSockets, `google-generativeai` (Gemini 2.5 Flash / Pro)

---

## 🚀 Local Development Setup

### 1. Backend (FastAPI)

```powershell
# Activate virtual environment
.venv\Scripts\activate          # Windows
# source .venv/bin/activate      # Linux / macOS

# Install dependencies
pip install -r backend/requirements.txt

# Run the API server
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
- **Detailed Backend Docs:** See [backend/README.md](backend/README.md)

---

## 🧪 Verification & Test Suite

```powershell
# Run full backend pytest suite (52 tests: Auth, OTP, RBAC, Auction WS, QR Payments, Rules/PDF)
set PYTHONPATH=backend
.venv\Scripts\python.exe -m pytest backend/tests -v

# Run frontend TypeScript check & production build
cd frontend
npm run build
```

---

<div align="center">

**Built for competitive football gamers • Powered by Phoenix Legends Esports Federation**

[🌐 Visit Live Arena](https://phoenix-legends.vercel.app) • [💬 Join Phoenix Legends Family (WhatsApp)](https://chat.whatsapp.com/DQgzvc9mQXCF1j6bhAUOAw?s=qt&p=a&mlu=4&ilr=4) • [📸 @PHOENIXLEGENDS_FC](https://www.instagram.com/phoenixlegends_fc?rpxt=anJqeXgwa3E1Nmhk)

</div>
