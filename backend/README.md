# 🔥 PHOENIX LEGENDS — Backend API

Official backend service for **PHOENIX LEGENDS**, the premier competitive esports portal specializing in **EA Sports FC** and **eFootball PES** tournaments.

Built with **FastAPI**, **SQLAlchemy 2.0**, **Pydantic v2**, and **PyJWT**, architected for scalability, role-based access control, and seamless integration with a **Next.js** frontend.

---

## 🏗️ Directory Structure

```text
Phoenix Legends/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── deps.py                 # JWT resolution, OAuth2 scheme, RBAC admin check
│   │   │   ├── v1/
│   │   │   │   ├── __init__.py         # Aggregates v1 sub-routers
│   │   │   │   ├── auth.py             # POST /api/auth/register & /api/auth/login
│   │   │   │   └── tournaments.py      # GET/POST /api/tournaments & /register
│   │   │   └── __init__.py
│   │   ├── core/
│   │   │   ├── __init__.py
│   │   │   ├── config.py               # Pydantic Settings (.env configuration & CORS)
│   │   │   └── security.py             # Bcrypt hashing & PyJWT encode/decode
│   │   ├── db/
│   │   │   ├── __init__.py
│   │   │   └── session.py              # SQLAlchemy engine, SessionLocal, get_db dependency
│   │   ├── models/
│   │   │   ├── __init__.py             # ORM models registry
│   │   │   ├── user.py                 # User ORM model & UserRole enum
│   │   │   ├── tournament.py           # Tournament ORM model, GameType & TournamentStatus
│   │   │   └── registration.py         # Registration ORM model & PaymentStatus
│   │   ├── schemas/
│   │   │   ├── __init__.py
│   │   │   ├── user.py                 # User validation schemas (Pydantic v2)
│   │   │   ├── tournament.py           # Tournament validation schemas
│   │   │   ├── registration.py         # Registration validation schemas
│   │   │   └── auth.py                 # Token and Login schemas
│   │   ├── __init__.py
│   │   └── main.py                     # FastAPI application, CORS middleware, Lifespan
│   ├── tests/
│   │   ├── __init__.py
│   │   └── test_api.py                 # Complete pytest test suite (100% pass)
│   ├── .env.example                    # Environment template
│   ├── .env                            # Active environment configuration
│   ├── requirements.txt                # Production dependencies
│   └── run.py                          # Local server launcher
├── run.py                              # Workspace root launcher
└── README.md
```

---

## ⚙️ Quick Start

### 1. Prerequisites
- Python 3.10+ (Tested on Python 3.14)
- Virtual Environment (`.venv`)

### 2. Activate Virtual Environment & Install Dependencies
```bash
# Windows
.venv\Scripts\activate
pip install -r backend/requirements.txt

# Linux / macOS
source .venv/bin/activate
pip install -r backend/requirements.txt
```

### 3. Run the Development Server
```bash
# From workspace root:
python run.py

# Or from backend/ directory:
cd backend
python run.py
```

The server will start at:
- **API URL:** `http://localhost:8000`
- **Interactive Swagger Docs:** `http://localhost:8000/docs`
- **ReDoc Documentation:** `http://localhost:8000/redoc`

---

## 🗄️ Database Configuration

By default, the backend runs on **SQLite** for instant zero-configuration local development:
```env
DATABASE_URL="sqlite:///./phoenix_legends.db"
```

To switch to **PostgreSQL** in production or local Docker:
1. Update `.env`:
```env
DATABASE_URL="postgresql+psycopg2://postgres:yourpassword@localhost:5432/phoenix_legends"
```
2. The engine in [session.py](file:///c:/Users/Aniruddha%20Paul/OneDrive/Desktop/Phoenix%20Legends/backend/app/db/session.py) automatically activates connection pooling (`pool_size=10`, `max_overflow=20`, `pool_pre_ping=True`).
3. Tables are automatically initialized upon startup via FastAPI's `lifespan` handler.

---

## 🔐 REST API Specifications

### 1. Authentication Endpoints

#### `POST /api/auth/register`
Creates a new player or administrator account.

**Request Body:**
```json
{
  "username": "fc_striker99",
  "email": "striker@phoenixlegends.gg",
  "password": "SecurePassword123!",
  "game_id": "PSN: PhoenixStriker",
  "role": "player"
}
```

**Response (`201 Created`):**
```json
{
  "id": 1,
  "username": "fc_striker99",
  "email": "striker@phoenixlegends.gg",
  "game_id": "PSN: PhoenixStriker",
  "role": "player",
  "is_active": true,
  "created_at": "2026-10-17T16:45:00.000000Z"
}
```

---

#### `POST /api/auth/login`
Authenticates player credentials and returns a signed JWT. Supports both **Next.js JSON body** and **OAuth2 form data** (for Swagger UI testing).

**Request Body (JSON):**
```json
{
  "username_or_email": "fc_striker99",
  "password": "SecurePassword123!"
}
```

**Response (`200 OK`):**
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer",
  "user": {
    "id": 1,
    "username": "fc_striker99",
    "email": "striker@phoenixlegends.gg",
    "game_id": "PSN: PhoenixStriker",
    "role": "player",
    "is_active": true,
    "created_at": "2026-10-17T16:45:00.000000Z"
  }
}
```

---

### 2. Tournament Endpoints

#### `GET /api/tournaments/`
Fetches competitions with filtering and aggregated registration counts.

**Query Parameters:**
- `game_type` *(optional)*: `FC` or `PES`
- `status` *(optional)*: `upcoming`, `ongoing`, `completed`
- `skip` *(optional)*: `0`
- `limit` *(optional)*: `50`

**Example Request:**
`GET /api/tournaments/?game_type=FC&status=upcoming`

**Response (`200 OK`):**
```json
[
  {
    "id": 1,
    "title": "Phoenix FC Champions Cup Season 1",
    "game_type": "FC",
    "entry_fee": 0,
    "prize_pool": 1000.0,
    "start_date": "2026-11-01T18:00:00Z",
    "status": "upcoming",
    "created_at": "2026-10-17T16:45:00.000000Z",
    "registered_players_count": 16
  }
]
```

---

#### `POST /api/tournaments/` *(Admin Only)*
Creates a new esports tournament. Requires a Bearer JWT whose token claims correspond to an `admin` role. Non-admins receive `403 Forbidden`.

**Headers:**
`Authorization: Bearer <ADMIN_JWT_TOKEN>`

**Request Body:**
```json
{
  "title": "eFootball Masters Invitational",
  "game_type": "PES",
  "entry_fee": 15,
  "prize_pool": 2500.0,
  "start_date": "2026-11-15T19:00:00Z"
}
```

**Response (`201 Created`):**
```json
{
  "id": 2,
  "title": "eFootball Masters Invitational",
  "game_type": "PES",
  "entry_fee": 15,
  "prize_pool": 2500.0,
  "start_date": "2026-11-15T19:00:00Z",
  "status": "upcoming",
  "created_at": "2026-10-17T16:45:00.000000Z",
  "registered_players_count": 0
}
```

---

#### `POST /api/tournaments/{id}/register` *(Authenticated Player)*
Enrolls the logged-in player into tournament `{id}`.

**Business Rules Enforced:**
1. Tournament must exist (`404` if missing).
2. Tournament status must be `upcoming` (`400` if ongoing or completed).
3. Player cannot register twice (`400` duplicate error with database constraint backup).
4. Entry fee calculation:
   - If `entry_fee == 0`: Sets `payment_status: "free"`
   - If `entry_fee > 0`: Sets `payment_status: "pending"`

**Headers:**
`Authorization: Bearer <PLAYER_JWT_TOKEN>`

**Response (`201 Created`):**
```json
{
  "id": 1,
  "user_id": 1,
  "tournament_id": 1,
  "payment_status": "free",
  "registration_date": "2026-10-17T16:46:00.000000Z",
  "user": {
    "id": 1,
    "username": "fc_striker99",
    "game_id": "PSN: PhoenixStriker",
    "role": "player"
  },
  "tournament": {
    "id": 1,
    "title": "Phoenix FC Champions Cup Season 1",
    "game_type": "FC",
    "entry_fee": 0,
    "status": "upcoming",
    "start_date": "2026-11-01T18:00:00Z"
  }
}
```

---

## 🌐 Next.js Frontend Integration

CORS middleware is configured in [main.py](file:///c:/Users/Aniruddha%20Paul/OneDrive/Desktop/Phoenix%20Legends/backend/app/main.py) to accept requests from:
- `http://localhost:3000`
- `http://127.0.0.1:3000`

### Next.js API Client Example:
```typescript
// lib/api.ts
const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";

export async function fetchTournaments(gameType?: "FC" | "PES", status?: string) {
  const params = new URLSearchParams();
  if (gameType) params.append("game_type", gameType);
  if (status) params.append("status", status);

  const res = await fetch(`${API_BASE}/tournaments/?${params.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Failed to fetch tournaments");
  return res.json();
}

export async function registerForTournament(tournamentId: number, token: string) {
  const res = await fetch(`${API_BASE}/tournaments/${tournamentId}/register`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });
  if (!res.ok) {
    const errorData = await res.json();
    throw new Error(errorData.detail || "Registration failed");
  }
  return res.json();
}
```

---

## 🧪 Running Automated Tests

Run the test suite with verbose output:
```bash
.venv\Scripts\pytest backend/tests/test_api.py -v
```

All 6 test suites validate data models, JWT validation, admin RBAC authorization, registration logic, and CORS preflight headers.
