# Fishbowl 🐟

A small real-time chat app: channels, live messages with history paging, presence
dots, Google or guest sign-in. The frontend talks to Firestore directly (guarded by
security rules); a tiny Cloud Run API handles the two things clients can't do safely
themselves (unique channel creation and presence cleanup).

> _Screenshot placeholder — two windows chatting in `#general`._

## Prerequisites

- **Node.js 20+**
- **Java 11+** (the Firebase emulators need a JRE — `brew install openjdk@17` on macOS)

No Firebase account, credentials, or cloud project required for local development.

## Quickstart

```sh
npm install
npm run dev
```

That's it. This starts the Firestore + Auth emulators, the API server on
`localhost:8787`, and the web app on [`localhost:5173`](http://localhost:5173).

To see the chat in action, open **two browser windows** at `localhost:5173`, click
**Continue as guest** in each (pick different names), create or join a channel, and
chat between the windows. Presence dots go green as each user arrives.

Everything runs against the local emulators under the fake project id
`demo-fishbowl` — data is in-memory and vanishes when you stop the dev stack.

### Demo data

With the dev stack running, populate the emulators from a second terminal:

```sh
npm run seed
```

This creates three demo users (Ada, Grace, Linus), the `#general` and `#random`
channels, and 80 messages in `#general` — enough to exercise the "load older
messages" paging (page size is 50). Safe to re-run; it only tops up what's missing.

## Development

| Command             | What it does                                            |
| ------------------- | ------------------------------------------------------- |
| `npm run dev`       | Emulators + web (5173) + API (8787), all with reload    |
| `npm run seed`      | Seed demo users/channels/messages into the emulators    |
| `npm test`          | All test suites (web, server, rules) against emulators  |
| `npm run typecheck` | TypeScript across all workspaces                        |
| `npm run lint`      | ESLint across the repo                                  |
| `npm run build`     | Production builds of `web/` and `server/`               |

## Architecture

```
Browser ──(Firestore SDK, security rules)──▶ Firestore
   │                                            ▲
   └──(/api/**)──▶ Cloud Run "fishbowl-api" ────┘  (Admin SDK, bypasses rules)
```

- **Client-direct Firestore**: reading channels, streaming/sending/deleting
  messages, membership, and presence heartbeats all go straight from the browser to
  Firestore. `firestore.rules` enforces authorship, field shapes, and size limits —
  the rules suite in `rules-tests/` covers them.
- **Cloud Run API** (`server/`, Express): two jobs only.
  - `POST /api/channels` — channel creation, because name uniqueness needs a
    transaction over the server-only `channelSlugs` index.
  - `POST /api/presence/sweep` — deletes presence docs older than 90s as hygiene
    (guarded by the `SWEEP_TOKEN` header; called by Cloud Scheduler in prod).
    Clients never depend on the sweep: they treat a user as online iff their
    `lastSeen` is within 60s.
- **Hosting**: Firebase Hosting serves `web/dist` and rewrites `/api/**` to the
  `fishbowl-api` Cloud Run service (see `firebase.json`). In dev, Vite proxies
  `/api` to `localhost:8787` instead.

### Data model

| Path                                | Written by      | Purpose                                     |
| ----------------------------------- | --------------- | ------------------------------------------- |
| `users/{uid}`                       | owner           | Profile: `displayName`, `photoURL`, `isGuest` |
| `channels/{id}`                     | server only     | `name`, `nameLower`, `createdBy`, `createdAt` |
| `channels/{id}/messages/{msgId}`    | author          | `text` (≤2000), `authorId`, `authorName`, `createdAt` |
| `channels/{id}/members/{uid}`       | that user       | Joined-channel record                        |
| `channels/{id}/presence/{uid}`      | that user       | Heartbeat doc; `lastSeen` (30s cadence)      |
| `channelSlugs/{nameLower}`          | server only     | Uniqueness index for channel names           |

## Deploying (manual only)

Deploys are always run by a human from a workstation. **CI never deploys** — the
GitHub Actions workflow only lints, typechecks, and tests.

### One-time Firebase/GCP project setup

1. Create a Firebase project (this also creates the GCP project) and enable
   **Firestore** (Native mode).
2. In **Authentication → Sign-in method**, enable **Google** and **Anonymous**.
3. Register a **Web app** in Project settings and note the `VITE_FIREBASE_*` config
   values.
4. Install and authenticate the CLIs: `firebase login` and `gcloud auth login`, and
   enable the Cloud Run + Cloud Build APIs
   (`gcloud services enable run.googleapis.com cloudbuild.googleapis.com`).

All three deploy scripts refuse to run without an explicit real project id — they
never fall back to the emulator-only `demo-fishbowl` project.

### 1. Rules and indexes

```sh
FIREBASE_PROJECT=<your-project> ./scripts/deploy-firebase.sh
```

Deploys `firestore.rules` and `firestore.indexes.json` (which includes the
collection-group index on `presence.lastSeen` that the sweep needs).

### 2. API server (Cloud Run)

```sh
SWEEP_TOKEN="$(openssl rand -hex 32)"   # keep this somewhere safe
GCP_PROJECT=<your-project> SWEEP_TOKEN="$SWEEP_TOKEN" ./scripts/deploy-server.sh
```

Builds `server/` from source and deploys it as the `fishbowl-api` service in
`us-central1` (override with `REGION=`), with `SWEEP_TOKEN` set in the service env.

**Schedule the presence sweep** (once per project):

```sh
gcloud scheduler jobs create http presence-sweep \
  --project=<your-project> \
  --schedule="* * * * *" \
  --uri="https://<cloud-run-service-url>/api/presence/sweep" \
  --http-method=POST \
  --headers="x-sweep-token=$SWEEP_TOKEN" \
  --oidc-service-account-email=<scheduler-sa>@<your-project>.iam.gserviceaccount.com
```

If the service doesn't allow unauthenticated invocations, grant the scheduler's
service account `roles/run.invoker` on the service; the `x-sweep-token` header is
required either way.

### 3. Web app (Firebase Hosting)

```sh
FIREBASE_PROJECT=<your-project> \
VITE_FIREBASE_API_KEY=... \
VITE_FIREBASE_AUTH_DOMAIN=<your-project>.firebaseapp.com \
VITE_FIREBASE_PROJECT_ID=<your-project> \
VITE_FIREBASE_STORAGE_BUCKET=<your-project>.appspot.com \
VITE_FIREBASE_MESSAGING_SENDER_ID=... \
VITE_FIREBASE_APP_ID=... \
./scripts/deploy-hosting.sh
```

Builds `web/` with the production Firebase config baked in and deploys it to
Hosting. The `/api/**` rewrite in `firebase.json` routes API calls to the
`fishbowl-api` Cloud Run service, so deploy the server (step 2) first.

---

_This repository started as a test tank for [gloop](https://github.com/dglazkov/gloop)'s
**Big Fish** capability: it began empty except for one deliberately broad seed issue,
which an autonomous loop decomposed and built. Expect machine-filed issues and
machine-opened PRs._
