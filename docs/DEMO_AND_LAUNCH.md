# Yapster — Day 15 Demo Video Script & LinkedIn Launch Post

Use this guide to record your **2-minute demo video** and publish your **Day 15 Track A launch post** on LinkedIn with `#ALTABuilder30`.

---

## 1. 2-Minute Demo Video Script

Target duration: **~1:50 – 2:00**. Open two browser windows side by side (normal + incognito) so real-time Socket.io sync is visible live.

### [0:00 – 0:25] Hook & Authentication
- **Show:** Login / Sign Up screen (`docs/screenshots/01-login.png`) and `/health` indicator (`API Connected`).
- **Say:**
  > "Hey everyone! For Days 1–15 of the ALTA Builder 30-Day Challenge, I built **Yapster** — a real-time squad and community chat app. Users sign up with bcrypt-hashed passwords and authenticate via JWT, with route guards protecting every workspace route."

### [0:25 – 0:55] Rooms Directory & Full CRUD
- **Show:** Rooms Directory, search bar (`?search=`), `Public` / `Squad Only` filters, creating a new room via `+ Create Room`, and editing/deleting a room you created.
- **Say:**
  > "Once logged in, you land in the Rooms Directory. You can search rooms by name or topic, filter between public and squad-only rooms, and create, edit, or delete rooms — with creator-only authorization enforced on the backend."

### [0:55 – 1:40] Real-Time Chat, Presence & Typing Indicators
- **Show:** Open the same room in both browser windows. Type in Window A so Window B shows `@user is yapping…`. Send messages back and forth and highlight the live `Squad Members` online counter updating in real time, plus in-room message search.
- **Say:**
  > "The core feature is low-latency real-time messaging powered by Socket.io with JWT handshake auth. When I start typing in one window, the other immediately shows the live typing indicator and online presence count. Messages persist in MongoDB with search and pagination for older history."

### [1:40 – 2:00] Testing, Deployment & Wrap-Up
- **Show:** Quick terminal run of `npm test` (16 server + 23 client tests passing) and `README.md` / `docs/DEPLOYMENT.md`.
- **Say:**
  > "On the engineering side, Yapster has 39 automated tests across API, Socket.io, and client helpers, plus production deployment configs for MongoDB Atlas, Render, and Vercel. Track A complete — excited to start Track B tomorrow!"

---

## 2. LinkedIn Launch Post Draft

```text
Day 15 of #ALTABuilder30 — Track A Complete! 🚀

Over the last 15 days, I designed, built, tested, and shipped Yapster ("Less waiting, more yapping") — a full-stack real-time squad and community chat platform.

What Yapster includes:
🔐 JWT auth + bcrypt password hashing + protected API & React routes
💬 Full CRUD for Public & Squad-Only Yap Rooms with search, filtering & pagination
⚡ Real-time WebSocket messaging with Socket.io (live presence + "is yapping..." typing indicators)
🗄️ Persistent MongoDB + Mongoose message history with keyword search
🧪 39 automated tests (16 backend API/Socket.io tests + 23 frontend unit tests)
☁️ Production configs ready for MongoDB Atlas, Render & Vercel

Biggest takeaway from Track A:
Shipping daily forced me to keep scope tight, lock down edge cases (private room auth, multi-tab Socket.io presence, regex-safe search, and strict production env checks), and verify every flow with real tests before moving on.

Check out the 2-minute demo below and explore the codebase on GitHub:
🔗 GitHub: https://github.com/jainilpatel301208/Yapster

Onward to Track B (Days 16–30: AI Product)! ⚡

#ALTABuilder30 #FullStack #MERN #SocketIO #React #NodeJS #BuildInPublic
```
