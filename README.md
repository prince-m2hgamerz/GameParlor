# Parlor — Multi-Game Web Platform

**Recommended Domain:** `https://play.m2hwebsolution.in`  
**Realtime Multiplayer Server:** `https://ws.m2hwebsolution.in`

26 playable classic board, strategy, puzzle, arcade, platformer (`Level Bihar`), sports, party, card (virtual points only), casual, and word/math games — with authoritative Socket.IO online multiplayer, Firebase Auth + Cloud Firestore, and a zero-admin player-driven tournament system.

## Local Development

```bash
npm install
cp .env.example .env.local   # fill Firebase keys + GOOGLE_APPLICATION_CREDENTIALS=./serviceAccountKey.json
npm run dev                  # starts Next.js (:3000) + Socket.IO (:3001)
```

## Verification

```bash
npm run typecheck
npm test
npm run build
```

## Production Deployment

1. **Web App (Vercel — `play.m2hwebsolution.in`)**
   - Region: `bom1` (Mumbai, colocated with Firestore `asia-south1`).
   - Add env vars from `.env.example` in Vercel Project Settings (`FIREBASE_PRIVATE_KEY` and `FIREBASE_CLIENT_EMAIL` as **Secret** — never upload `serviceAccountKey.json`).
   - Set `NEXT_PUBLIC_APP_URL=https://play.m2hwebsolution.in` and `NEXT_PUBLIC_SOCKET_URL=https://ws.m2hwebsolution.in`.
   - Set `SOCKET_INTERNAL_URL=https://ws.m2hwebsolution.in` and a strong random `INTERNAL_SOCKET_SECRET`.
2. **Multiplayer Socket.IO Server (`ws.m2hwebsolution.in`)**
   - Deploy `Dockerfile.socket` to **Railway** (`railway.json`) or **Render** (`render.yaml`).
   - Set `CORS_ORIGIN=https://play.m2hwebsolution.in`, the same `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY`, and the same `INTERNAL_SOCKET_SECRET` (plus optional `REDIS_URL`).
3. **Firebase Auth Authorized Domains**
   - In Firebase Console → Authentication → Settings → Authorized domains, add `play.m2hwebsolution.in` (and your `.vercel.app` preview URL).
4. **Cloudflare DNS (`m2hwebsolution.in`)**
   - Add `CNAME play` → Vercel's assigned target (DNS only).
   - Add `CNAME ws` → Railway/Render assigned hostname (DNS only).
