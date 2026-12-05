# Yapster Production Deployment Guide (Free Hosting)

This guide covers deploying all three parts of **Yapster** — **MongoDB Atlas (Database)**, **Render (Backend API + Socket.io)**, and **Vercel (React Frontend)** — with all secrets stored strictly in environment variables.

---

## 1. Database — MongoDB Atlas (Free M0 Tier)

1. Create a free cluster at [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user with a strong password under **Database Access**.
3. Under **Network Access**, allow access from anywhere (`0.0.0.0/0`) so Render's dynamic IPs can connect.
4. Copy the connection string:
   ```text
   mongodb+srv://<username>:<password>@<cluster>.mongodb.net/yapster?retryWrites=true&w=majority
   ```

---

## 2. Backend — Render Web Service (Free Tier)

The repository includes [render.yaml](../render.yaml) configured for `server/`.

1. In [Render](https://render.com), click **New + → Blueprint** (or **Web Service**) and connect this GitHub repository.
2. If creating manually:
   - **Root Directory:** `server`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/health`
3. Set these **Environment Variables** in the Render dashboard:
   - `NODE_ENV` = `production`
   - `MONGODB_URI` = your MongoDB Atlas URI from Step 1
   - `JWT_SECRET` = a long random secret (at least 32 characters; Render can auto-generate)
   - `JWT_EXPIRES_IN` = `7d`
   - `CLIENT_URL` = your deployed frontend URL (comma-separated if multiple, e.g. `https://yapster.vercel.app`)
4. Deploy and verify `https://<your-render-service>.onrender.com/health` returns `"status": "OK"` and `"database": { "status": "connected" }`.

---

## 3. Frontend — Vercel (Free Hobby Tier)

The repository includes [client/vercel.json](../client/vercel.json) (and [client/public/_redirects](../client/public/_redirects) for Netlify/Render Static) to support client-side routing on refresh.

1. In [Vercel](https://vercel.com), click **Add New → Project** and import this repository.
2. Set **Root Directory** to `client` (Framework Preset: **Vite**).
3. Add the **Environment Variable**:
   - `VITE_API_URL` = `https://<your-render-service>.onrender.com` (no trailing slash)
4. Deploy.
5. Copy the resulting Vercel URL (e.g. `https://yapster-app.vercel.app`) and add it to `CLIENT_URL` in your Render backend environment variables, then trigger a backend redeploy so CORS & Socket.io accept requests from your live frontend.

---

## 4. End-to-End Smoke Test

1. Open your live frontend URL in a browser (and a second incognito window).
2. Sign up two accounts and confirm the sidebar shows **Real-Time Live**.
3. Create a room, open it in both windows, and verify typing indicators (`@user is yapping…`), online presence count, and instant Socket.io message delivery work end-to-end.
