# Yapster — Real-Time Squad & Community Chat Platform

> **"Less waiting, more yapping."** A full-stack, real-time messaging workspace built for squads, campus circles, and developer teams during **Track A (Days 1–15)** of the **ALTA Builder 30-Day Project Challenge**.

---

## Problem Statement

Group communication for project teams and student circles is often scattered across clunky platforms. Messaging apps lack channel-based organization and topic context, while enterprise tools feel heavy and rigid for student squads. **Yapster** provides a focused, dark-mode real-time chat workspace with organized topic channels ("Yap Rooms"), JWT authentication, full Room CRUD, message search and pagination, and instant WebSocket messaging via Socket.io.

---

## Screenshots

### 1. Authentication (Login & Sign Up)
![Yapster Login Screen](docs/screenshots/01-login.png)

### 2. Rooms Directory (Search, Privacy Filters & Live Status)
![Yapster Rooms Directory](docs/screenshots/02-rooms-directory.png)

### 3. Real-Time Chat Room (Live Messages, Presence & Typing Indicators)
![Yapster Real-Time Chat Room](docs/screenshots/03-room-chat-realtime.png)

### 4. Account Profile (`/api/auth/me`)
![Yapster Account Profile](docs/screenshots/04-profile.png)

---

## Features

### Implemented (Track A MVP — Days 1–15)
- **User Authentication:** Sign up and login (by email or username) with `bcryptjs` password hashing and signed JWT tokens.
- **Protected Routes & Middleware:** Express JWT middleware (`protect`) on backend endpoints and React Router `ProtectedRoute` / `PublicOnlyRoute` guards on the frontend.
- **Yap Rooms CRUD:** Create, browse, edit, and delete public or private (`Squad Only`) rooms, with creator-only authorization checks on updates and deletes.
- **Room Discovery & Search:** Debounced search across room name, display name, description, and topic, privacy filtering, and pagination (`page`, `limit`).
- **Message Persistence & Pagination:** MongoDB/Mongoose persistence for room messages with keyword search and chronological pagination (`Load older messages`).
- **Real-Time Messaging (Socket.io):** Authenticated Socket.io handshake (`auth.token` / `Authorization: Bearer`) supporting instant message broadcast (`message:new`).
- **Live Presence & Typing Indicators:** Real-time room online member list (`room:presence`) and multi-user typing status (`@user is yapping…` via `typing:start` / `typing:stop` / `typing:update`).
- **Resilient UX & Validation:** Client and server input validation, regex-safe search escaping, loading indicators, error alerts, and unread-below scroll prompts.
- **Automated Test Suites:** 16 backend tests and 23 frontend unit tests powered by Node's built-in test runner (`node --test`).
- **Production Deployment Configs:** Environment validation (`validateProductionEnv`), multi-origin CORS configuration, `render.yaml`, and `client/vercel.json` / `_redirects`.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, React Router 7, Vite 6, Lucide React, Socket.io Client |
| **Backend** | Node.js (ESM), Express 4, Socket.io 4, Morgan, CORS |
| **Database** | MongoDB + Mongoose 8 |
| **Auth & Security** | JSON Web Tokens (`jsonwebtoken`), `bcryptjs`, strict production env validation |
| **Testing** | Node.js built-in test runner (`node --test`) |
| **Deployment** | Render (Backend + Socket.io), Vercel (Frontend), MongoDB Atlas (Database) |

---

## Project Structure

```text
.
├── client/                  # React + Vite frontend
│   ├── public/              # Static assets & SPA _redirects
│   ├── src/
│   │   ├── components/      # Layout, modals, route guards
│   │   ├── context/         # AuthContext, SocketContext
│   │   ├── pages/           # Login, Signup, Rooms, RoomDetail, Profile, NotFound
│   │   ├── services/        # REST API client & Socket.io helpers
│   │   ├── styles/          # Design tokens & global dark-mode CSS
│   │   └── utils/           # Formatting & form validation helpers
│   ├── tests/               # Client unit tests (node --test)
│   └── vercel.json          # Vercel SPA rewrite rules
├── server/                  # Express + Socket.io backend
│   ├── config/              # MongoDB connection & production env/CORS config
│   ├── controllers/         # Auth, Health, Room, Message handlers
│   ├── middlewares/         # JWT protect & global error handlers
│   ├── models/              # User, Room, Message Mongoose schemas
│   ├── routes/              # /health, /api/auth, /api/rooms
│   ├── services/            # Chat access & message creation service
│   ├── socket/              # Socket.io server & PresenceStore
│   ├── tests/               # Backend API, env, service & Socket.io tests
│   └── utils/               # JWT signing & request validators
├── docs/
│   ├── screenshots/         # UI screenshots
│   ├── SCHEMA.md            # Database ER diagram & collection specs
│   ├── WIREFRAMES.md        # Screen wireframes
│   ├── DEPLOYMENT.md        # MongoDB Atlas + Render + Vercel guide
│   └── DEMO_AND_LAUNCH.md   # 2-minute demo script & LinkedIn launch post draft
├── FEATURES.md              # Problem statement, roles & MVP scope
└── render.yaml              # Render web service blueprint
```

---

## API & Socket.io Reference

### REST Endpoints
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Server & database health status |
| `POST` | `/api/auth/signup` | Public | Register a new user and return JWT |
| `POST` | `/api/auth/login` | Public | Authenticate via email or username and return JWT |
| `GET` | `/api/auth/me` | Bearer JWT | Return current authenticated user profile |
| `GET` | `/api/rooms` | Bearer JWT | List rooms (`?search=&isPrivate=&page=&limit=`) |
| `POST` | `/api/rooms` | Bearer JWT | Create a new Yap Room |
| `GET` | `/api/rooms/:id` | Bearer JWT | Get room details & members |
| `PUT` | `/api/rooms/:id` | Bearer JWT | Update room details (creator only) |
| `DELETE` | `/api/rooms/:id` | Bearer JWT | Delete room & its messages (creator only) |
| `GET` | `/api/rooms/:roomId/messages` | Bearer JWT | List room messages (`?search=&page=&limit=`) |
| `POST` | `/api/rooms/:roomId/messages` | Bearer JWT | Persist & broadcast a room message |

### Socket.io Events
- **Handshake:** Pass JWT via `socket.handshake.auth.token` or `Authorization: Bearer <token>`.
- **Client → Server:** `room:join`, `room:leave`, `message:send`, `typing:start`, `typing:stop`
- **Server → Client:** `message:new`, `room:presence`, `typing:update`

---

## Run Locally

### Prerequisites
- Node.js `v20+`
- A MongoDB connection string (local MongoDB or MongoDB Atlas M0)

### 1. Clone the repository
```bash
git clone https://github.com/jainilpatel301208/Yapster.git
cd Yapster
```

### 2. Configure & start the backend (`server/`)
```bash
cd server
npm install
cp .env.example .env
```
Update `server/.env` with your local or Atlas values:
```env
PORT=5001
NODE_ENV=development
MONGODB_URI=mongodb://localhost:27017/yapster
JWT_SECRET=replace_with_a_strong_random_secret_at_least_32_chars
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
```
Start the backend server:
```bash
npm run dev
```
The API + Socket.io server runs at `http://localhost:5001` (verify `http://localhost:5001/health`).

### 3. Configure & start the frontend (`client/`)
Open a second terminal:
```bash
cd client
npm install
npm run dev
```
By default in local development, Vite runs at `http://localhost:5173` and proxies `/api`, `/health`, and `/socket.io` to `http://localhost:5001` (you can also set `VITE_API_URL` in `client/.env` using `client/.env.example`).

---

## Testing & Production Build

### Backend Tests (16 tests)
```bash
cd server
npm test
```
Covers `/health`, error handling, signup/login/JWT auth middleware, Room CRUD & ownership, Message search/pagination, `chatService`, production env validation, `PresenceStore`, and end-to-end Socket.io events.

### Frontend Tests & Build (23 tests)
```bash
cd client
npm test
npm run build
```
Covers REST API client serialization, formatting helpers, Socket.io client/presence helpers, and form/message validation rules, plus the Vite production bundle (`client/dist/`).

---

## Deployment

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for step-by-step instructions to deploy **MongoDB Atlas**, **Render** (`render.yaml`), and **Vercel** (`client/vercel.json`) with environment-variable secret management.

---

## Demo Video & Launch Post

- **2-Minute Demo Walkthrough Script & LinkedIn Post Draft:** [docs/DEMO_AND_LAUNCH.md](docs/DEMO_AND_LAUNCH.md)
- **Demo Video Link:** _Add your recorded 2-minute walkthrough link here_
- **LinkedIn Launch Post:** _Add your `#ALTABuilder30` LinkedIn post URL here_
