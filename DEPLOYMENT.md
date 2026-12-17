# Chat App — Run locally & deploy (Netlify + Render + MongoDB Atlas)

This app has two parts, and they are hosted in two places:

| Part | Tech | Where it runs | Why |
|---|---|---|---|
| Front end (`/frontend`) | React (Create React App) + Chakra UI | **Netlify** | Static site hosting, free, fast CDN |
| Back end (`/backend`) | Express + Socket.io | **Render** (Web Service) | Netlify can't run an always-on Node server or WebSockets |
| Database | MongoDB | **MongoDB Atlas** (free cluster) | Hosted MongoDB |
| Photos, videos, documents, voice notes | File upload | **Built in** (stored in your MongoDB) — Cloudinary optional | Nothing to set up. Cloudinary (step 5) is only worth adding for heavy media use |
| Password reset emails (optional) | Email | **Resend** | Sends "reset your password" links |
| Push notifications (optional) | Web Push | built in (VAPID keys) | Notifies people when the app is closed |
| GIFs & stickers (optional) | GIF search | **GIPHY** | Tenor's API shut down in June 2026 |
| Calls on strict networks (recommended) | TURN relay | e.g. **Metered.ca / Twilio / Cloudflare** | Relays call audio/video when a direct connection isn't possible |

```
Browser ──HTTPS──> Netlify (React build)
   │
   ├──HTTPS /api/*──────> Render (Express)  ──> MongoDB Atlas
   └──WebSocket (socket.io)──> Render (same server)
```

Do the steps **in this order**: Atlas → GitHub → Render → Netlify → update Render's `CLIENT_URL`.

---

## 0. Run it locally first

Needs Node 18+.

```bash
# from the project root
npm install
cp .env.example .env          # then fill in MONGO_URI and JWT_SECRET (see step 1)
npm run dev                   # backend on http://localhost:5000

# in a second terminal
cd frontend
npm install
npm start                     # front end on http://localhost:3000
```

Locally you don't need any front-end env vars: the CRA `proxy` sends `/api` calls to port 5000,
and the socket connects to `http://localhost:5000`.
Photo, video, document, audio and voice-note uploads work out of the box: files are stored in your MongoDB database (up to 25 MB each). After pulling these changes run `npm install` once in the project folder (adds `multer`, the upload handler).

---

## 1. MongoDB Atlas (database)

1. Sign up at <https://cloud.mongodb.com> and create a **Free** cluster (the M0 tier).
2. **Database Access** → *Add New Database User* → username + password (avoid `@ : / ?` in the password, or URL-encode them). Role: *Read and write to any database*.
3. **Network Access** → *Add IP Address* → **Allow access from anywhere** (`0.0.0.0/0`).
   Render's free tier doesn't have fixed outgoing IPs, so this is required.
4. **Database** → *Connect* → *Drivers* → copy the connection string. Insert your password and a database name:
   ```
   mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/chat-app?retryWrites=true&w=majority
   ```
   This is your `MONGO_URI`.

---

## 2. Push the code to GitHub

Netlify and Render both deploy from a Git repo.

```bash
cd chat-app-init-app
git init
git add .
git commit -m "Redesigned chat app"
git branch -M main
git remote add origin https://github.com/<you>/chat-app.git
git push -u origin main
```

`.env` files, `node_modules` and `_backup_original/` are in `.gitignore`, so your secrets aren't pushed.

---

## 3. Render (backend API + Socket.io)

1. Sign up at <https://render.com> → **New +** → **Web Service** → connect your GitHub repo.
2. Settings:
   | Field | Value |
   |---|---|
   | Root Directory | *(leave empty — the repo root)* |
   | Runtime | Node |
   | Build Command | `npm install` |
   | Start Command | `npm start` |
   | Instance Type | Free (or Starter for no sleeping) |
   | Health Check Path (Advanced) | `/api/health` |
3. **Environment Variables**:
   | Key | Value |
   |---|---|
   | `MONGO_URI` | your Atlas string from step 1 |
   | `JWT_SECRET` | a long random string (e.g. run `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`) |
   | `CLIENT_URL` | `http://localhost:3000` for now — you'll change it in step 6 |
   | `NODE_ENV` | `production` |
   *(Don't set `PORT` — Render provides it.)*
4. **Create Web Service**. When it's live, open `https://<your-service>.onrender.com/api/health` — you should see `{"status":"ok"}`.
   Copy that base URL (without `/api/health`), e.g. `https://chat-app-api.onrender.com`.

> **Free plan note:** Render's free web services go to sleep after 15 minutes without traffic, and the first request after that takes about a minute to wake up. Live chats keep it awake. For a real product, use a paid instance.

---

## 4. Netlify (front end)

The repo already contains `netlify.toml`, which tells Netlify to build `/frontend` and to serve `index.html` for every route (so refreshing `/chats` works).

1. Sign up at <https://app.netlify.com> → **Add new site** → **Import an existing project** → GitHub → pick the repo.
2. Netlify reads `netlify.toml`, so the fields fill themselves in:
   Base directory `frontend` · Build command `npm run build` · Publish directory `frontend/build`.
3. Before deploying, open **Environment variables** (or later: *Site configuration → Environment variables*) and add:
   | Key | Value |
   |---|---|
   | `REACT_APP_API_URL` | your Render URL, e.g. `https://chat-app-api.onrender.com` (no trailing slash) |
   | `REACT_APP_CLOUDINARY_CLOUD_NAME` | *(optional, step 5)* |
   | `REACT_APP_CLOUDINARY_UPLOAD_PRESET` | *(optional, step 5)* |
4. **Deploy**. You'll get a URL like `https://chat-app-xyz.netlify.app` (rename it under *Site configuration → Change site name*).

> `REACT_APP_*` values are baked in **at build time**. After changing one, run **Deploys → Trigger deploy → Clear cache and deploy site**.

---

## 5. Cloudinary (optional — offload media from your database)

Uploads already work without this: files go into MongoDB (GridFS). The free Atlas tier holds 512 MB in total, so if people send many videos, add Cloudinary and the app automatically uploads there instead (and gets thumbnails and iPhone-friendly audio for free).


Without it, sign-up still works (avatars show initials) and the 🎤 voice-note button is hidden.

1. Sign up at <https://cloudinary.com>. Your **Cloud name** is on the dashboard.
2. **Settings (gear) → Upload → Upload presets → Add upload preset**
   - Signing mode: **Unsigned**
   - Folder: `chat-app` (optional)
   - Leave **Allowed formats** empty (voice notes are uploaded as audio, which Cloudinary files under "video")
   - Save, and copy the preset name.
3. Put both values into Netlify's env vars (step 4) and redeploy.

---

## 6. Connect the two: allow your Netlify URL on Render

Back on Render → your service → **Environment** → set:

```
CLIENT_URL=https://chat-app-xyz.netlify.app,http://localhost:3000
```

(comma separated, no trailing slashes). Save; Render redeploys automatically.
Netlify deploy previews (`https://deploy-preview-5--chat-app-xyz.netlify.app`) are allowed automatically.

**Done.** Open your Netlify URL, sign up with two accounts (e.g. one normal window + one private window), and chat between them.

### Guest login button
The "Use guest credentials" button fills `guestuser@guest.com` / `guest12345`.
For it to work on your new database, sign up once with exactly those details.

---

## 7. Extra features — what each one needs

| Feature | Needs | Notes |
|---|---|---|
| ⏰ **Scheduled messages** | nothing extra | Runs on the backend (checks every 15 s). On Render's **free** plan the server sleeps after 15 min idle, so a message due while it's asleep is sent as soon as it wakes. Use a paid instance (or an uptime pinger on `/api/health`) if exact timing matters. |
| ⏱ **Disappearing moments** | nothing extra | MongoDB deletes expired messages automatically (TTL index, created on first start). Deletion can lag ~1 minute; the app hides them on time anyway. "After it's seen" vanishes once **every** other member has opened the chat. |
| 📊 **Polls** | nothing extra | Live vote counts over Socket.io. |
| 📌 **Pinned checklist & notes** | nothing extra | One shared board per chat (pin icon in the chat header). |
| 🎧 **Mood / focus status** | nothing extra | Set it from the chip next to your avatar. It clears itself at the chosen time. |
| 🎤 **Voice notes + transcripts** | Nothing (built-in storage) | Transcripts use the browser's built-in speech recognition — free, no key. Works in **Chrome, Edge and Safari**; Firefox records voice notes without a transcript. Microphone needs HTTPS (Netlify is HTTPS) and the user's permission. |

---

## 8. More features — what each one needs

| Feature | Needs | Notes |
|---|---|---|
| 🔢 Unread counts that survive refresh | nothing extra | Worked out on the server from when you last read each chat. |
| 🟢 Online / last seen, ✓ ✓✓ read ticks | nothing extra | ✓ sent · grey ✓✓ delivered (everyone has been online since) · blue ✓✓ read by everyone. Presence is kept in memory, so it assumes **one** Render instance. |
| 📷 Photos, 🎬 videos, 🎵 audio & 📎 documents (≤25 MB) | Nothing (built-in storage); Cloudinary optional | Stored in MongoDB GridFS and streamed with seeking support. HTML/SVG and other risky types always download instead of opening. |
| ✏️ Edit (48 h) / 🗑 delete for everyone | nothing extra | Long-press or right-click a message. |
| 📜 "Load older messages" | nothing extra | Chats load 50 messages at a time; scroll up for more. |
| 👤 Edit profile, change password | nothing extra | ⋮ menu → **Profile & settings**. |
| 🔑 Forgot password | Resend | See below. Link hidden until configured. |
| 🛡 Security | nothing extra | Security headers (helmet), rate limits (20 login tries / 15 min per IP; 60 AI requests / hour per user), request-body sanitising against Mongo injection. |
| 🔔 Push notifications | VAPID keys | See below. Sent only to people who aren't online right now. |
| ⌨️ "Rahul is typing…" in groups | nothing extra | |
| 🧵 Topic threads (groups) | nothing extra | "Thread" on any group message; replies don't clutter the main chat. |
| 🔒 Secret chats (end-to-end encrypted) | a modern browser (HTTPS) | See below. |

### Password reset (Resend)
1. Sign up at <https://resend.com>, create an **API key**, and (for real use) verify your sending domain.
2. On Render add `RESEND_API_KEY`, `EMAIL_FROM` (e.g. `Chat App <no-reply@yourdomain.com>`; `onboarding@resend.dev` works for testing to your own address) and `APP_URL` = your Netlify URL.
3. Check `/api/config` shows `"passwordReset": true`. Links expire after 30 minutes; only a hash of the token is stored.

### Push notifications
1. On your computer run `npx web-push generate-vapid-keys`.
2. On Render add `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:you@example.com`). Never put the private key in Netlify.
3. Each person turns them on in **Profile & settings → Notifications**. On iPhone/iPad the site must first be added to the Home Screen (Share → Add to Home Screen).

### Secret chats — how they work
* ⋮ menu → **🔒 New secret chat**, or **Start secret chat** in someone's contact info.
* Each browser creates its own key pair; the **private key never leaves that browser** (stored non-exportable in IndexedDB). The server only ever stores ciphertext.
* The other person taps the chat and **Accept here** on one of their devices. From then on the chat lives only on those two devices (like Telegram). Logging in elsewhere won't show its messages; clearing site data on a device loses that device's secret chats.
* Compare the emoji **encryption key** in contact info on both screens to rule out a man-in-the-middle.
* Off in secret chats (they'd need the server to read messages): polls, scheduling, threads, pinned notes, editing, attachments and voice notes. Disappearing timers, replies, reactions and delete still work.

---

## 9. Calls, search, repeating messages, GIFs

| Feature | Needs | Notes |
|---|---|---|
| 📞 Voice & 🎥 video calls (1:1) | HTTPS + mic/camera permission; TURN recommended | Phone / camera buttons in a 1:1 chat header. Rings on all the other person's devices; answering on one stops the rest. A call log ("📞 Voice call · 3:12", "Missed video call" + **Call back**) is added to the chat. Works in secret chats too (no log there). |
| 🔍 Message search | nothing extra | Sidebar search now also finds **messages in all chats**; the 🔍 in a chat header searches that chat and jumps to the message (loading older history if needed). Secret chats are searched on the device only. |
| 🔁 Repeating scheduled messages | nothing extra | Schedule → **Repeat**: every day / weekday / week / month. Uses your time zone, so 9 AM stays 9 AM. Delete it from the scheduled list to stop it. |
| 🎞️ GIFs & 🧩 stickers | `GIPHY_API_KEY` | **+** → "GIF or sticker". Searches go through your server (key stays secret, results cached 10 min). |

### Calls — how they work, and why TURN matters
* Calls use **WebRTC**: the server only passes connection details; audio/video flows directly between the two browsers, encrypted (DTLS-SRTP).
* Google's free **STUN** servers are built in, which is enough for most home Wi-Fi and mobile data.
* About 10–20% of connections (strict office/college networks, some mobile carriers) can't connect directly and need a **TURN relay**. Without one those calls show "Call failed — connection problem".
  1. Create a TURN service (Metered.ca has a free tier; Twilio, Cloudflare Calls or your own `coturn` also work).
  2. On Render add `TURN_URLS` (comma-separated, e.g. `turn:a.relay.metered.ca:80,turns:a.relay.metered.ca:443`), `TURN_USERNAME`, `TURN_CREDENTIAL`.
* Calls need HTTPS (Netlify is) and the browser's microphone/camera permission. iPhone: Safari 15+ works; keep the app open.
* Calls are 1:1. Group calls would need a media server (e.g. LiveKit) — a good next step.
* Presence/call state is in memory, so run **one** Render instance.

### GIPHY setup
1. Create an app at <https://developers.giphy.com/dashboard> → **API** → copy the key.
2. On Render add `GIPHY_API_KEY`. Check `/api/config` shows `"gifs": true`.
3. New keys are **beta: 100 requests/hour** (our cache stretches this). For a public launch, apply for a production key in the dashboard.
4. GIPHY requires "Powered by GIPHY" attribution in the picker — it's there as text; for production swap in their official logo from the GIPHY attribution kit.

---

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Netlify build fails on a lint warning | Netlify builds with `CI=true`, so warnings count as errors. The code currently builds cleanly; if you add code, run `CI=true npm run build` in `frontend` before pushing. |
| Login says "Network Error" | `REACT_APP_API_URL` missing or wrong on Netlify, **or** you didn't redeploy after setting it, **or** the Render service is still waking up (wait ~1 min). |
| Browser console: "blocked by CORS policy" | Your Netlify URL isn't in Render's `CLIENT_URL` exactly (check `https://`, no trailing `/`). |
| Messages only appear after refresh | Socket blocked: same `CLIENT_URL` fix as above. Check the browser console for `socket.io` errors. |
| Render logs: `MongoDB connection error` | Wrong password in `MONGO_URI`, special characters not URL-encoded, or Atlas Network Access doesn't include `0.0.0.0/0`. |
| `/chats` shows Netlify 404 on refresh | `netlify.toml` missing from the repo root (it has the SPA redirect). |
| Photo upload fails | Preset must be **Unsigned**; cloud name/preset spelled exactly; redeploy Netlify after setting them. |
| No 🎤 button | You are in a secret chat or editing a message, or the browser has no microphone support. |
| "Microphone unavailable" | The browser blocked mic access — click the lock icon in the address bar and allow the microphone. |
| Voice note has no transcript | Firefox doesn't support speech recognition; or nothing was said clearly. The audio still sends. |
| Scheduled message arrived late | Render free plan was asleep — see section 7. |
| No "Forgot password?" link | `RESEND_API_KEY`/`EMAIL_FROM` not set on Render. |
| Reset email never arrives | With `onboarding@resend.dev` Resend only delivers to your own account email — verify a domain. Check Render logs for "Email failed". |
| Notifications "Turn on" missing | VAPID keys not set on Render (check `pushPublicKey` in `/api/config`), or browser unsupported. |
| Secret chat says "lives on another device" | It was created/accepted in a different browser. Open it there, or start a new secret chat here. |
| Call rings but never connects / "connection problem" | Add a TURN server (section 9). Both people need mic permission. |
| No call buttons | Calls are 1:1 only; in secret chats they appear only on the device the chat lives on. |
| No "GIF or sticker" option | `GIPHY_API_KEY` missing on Render (or it's a secret chat). |
| "Too many GIF searches" | Beta GIPHY key limit (100/hour) — wait, or upgrade the key. |
| Lots of `429 Too many requests` | Rate limits — wait 15 minutes, or raise the limits in `backend/middleware/rateLimits.js`. |

---

## Environment variable reference

**Backend** (`.env` locally, Render in production) — see `.env.example`

| Name | Required | Example |
|---|---|---|
| `MONGO_URI` | yes | `mongodb+srv://…/chat-app` |
| `JWT_SECRET` | yes | long random string |
| `CLIENT_URL` | yes in prod | `https://chat-app-xyz.netlify.app,http://localhost:3000` |
| `PORT` | no | `5000` locally; Render sets it |
| `NODE_ENV` | no | `production` hides error stack traces |
| `RESEND_API_KEY` | no | enables password reset emails |
| `EMAIL_FROM` | with Resend | `Chat App <no-reply@yourdomain.com>` |
| `APP_URL` | no | front-end URL used in reset links |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | no | enable push notifications |
| `VAPID_SUBJECT` | with VAPID | `mailto:you@example.com` |
| `GIPHY_API_KEY` | no | enables GIFs & stickers |
| `TURN_URLS` / `TURN_USERNAME` / `TURN_CREDENTIAL` | recommended for calls | TURN relay for strict networks |
| `DISABLE_SCHEDULER` | no | `true` turns off the scheduled-message sender (e.g. if you run 2+ instances and want only one sending) |

**Front end** (`frontend/.env.local` locally, Netlify in production) — see `frontend/.env.example`

| Name | Required | Example |
|---|---|---|
| `REACT_APP_API_URL` | yes in prod | `https://chat-app-api.onrender.com` |
| `REACT_APP_SOCKET_URL` | no | defaults to `REACT_APP_API_URL` |
| `REACT_APP_CLOUDINARY_CLOUD_NAME` | no (uploads use built-in storage without it) | `my-cloud` |
| `REACT_APP_CLOUDINARY_UPLOAD_PRESET` | no | `chat-app` |

## Chat wallpaper, profile "About", contacts

- **Wallpaper:** ⋮ menu → *Chat wallpaper* (or Profile & settings → Chat wallpaper). Pick a colour, a gradient or upload a photo, with a dim slider. Saved to your account, so it follows you to every device.
- **Profile:** tap your avatar (top left) to change photo, name and a 140-character *About* line, shown to others on your profile and in the contacts list.
- **Contacts:** everyone on the app you haven't chatted with yet is listed under *Contacts on the app*, below your chats. Tap one to start a chat.
