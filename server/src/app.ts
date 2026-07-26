import express from "express";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { requireAuth, type AuthedRequest } from "./auth.js";
import { db } from "./firebase.js";

const CHANNEL_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 _-]*$/;

// Presence docs older than this are considered stale and swept.
const PRESENCE_TTL_MS = 90_000;

// Firestore batched writes are capped at 500 operations.
const BATCH_LIMIT = 500;

export function createApp(): express.Express {
  const app = express();
  app.use(express.json());

  // Minimal env-driven CORS. In dev the Vite origin (http://localhost:5173)
  // is allowed so the web app can call the API directly; in prod requests
  // arrive same-origin through the Firebase Hosting rewrite (/api/** →
  // fishbowl-api), so no CORS headers are needed — set CORS_ORIGIN="" to
  // disable, or to another origin to allow it.
  const corsOrigin = process.env.CORS_ORIGIN ?? "http://localhost:5173";
  app.use((req, res, next) => {
    if (corsOrigin && req.headers.origin === corsOrigin) {
      res.setHeader("Access-Control-Allow-Origin", corsOrigin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
    }
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  });

  const api = express.Router();

  api.get("/healthz", (_req, res) => {
    res.json({ ok: true });
  });

  // Channel creation is server-only because name uniqueness requires a
  // transaction over the channelSlugs/{nameLower} index doc, which security
  // rules deny to clients entirely.
  api.post("/channels", requireAuth, async (req: AuthedRequest, res) => {
    const raw = (req.body as { name?: unknown } | undefined)?.name;
    if (typeof raw !== "string") {
      res.status(400).json({ error: "name is required" });
      return;
    }
    const name = raw.trim();
    if (name.length < 3 || name.length > 40 || !CHANNEL_NAME_RE.test(name)) {
      res.status(400).json({
        error:
          "name must be 3-40 characters: letters, digits, spaces, _ or -, starting with a letter or digit",
      });
      return;
    }

    const nameLower = name.toLowerCase();
    const uid = req.user!.uid;

    try {
      const channelRef = db.collection("channels").doc();
      const slugRef = db.collection("channelSlugs").doc(nameLower);
      const created = await db.runTransaction(async (tx) => {
        const slug = await tx.get(slugRef);
        if (slug.exists) return false;
        tx.create(slugRef, { channelId: channelRef.id });
        tx.create(channelRef, {
          name,
          nameLower,
          createdBy: uid,
          createdAt: FieldValue.serverTimestamp(),
        });
        return true;
      });
      if (!created) {
        res.status(409).json({ error: "name taken" });
        return;
      }
      res.status(201).json({ id: channelRef.id, name });
    } catch (err) {
      console.error("channel create failed", err);
      res.status(500).json({ error: "internal error" });
    }
  });

  // Sweeps stale presence docs (clients may only delete their own doc, and
  // often can't — e.g. tab crash — so a server job cleans up). In prod this
  // is invoked by Cloud Scheduler with the shared SWEEP_TOKEN header, and is
  // additionally protected by Cloud Run IAM (the scheduler's service account
  // has run.invoker; unauthenticated calls never reach the container).
  api.post("/presence/sweep", async (req, res) => {
    const expected = process.env.SWEEP_TOKEN;
    if (!expected) {
      res.status(503).json({ error: "sweep not configured" });
      return;
    }
    if (req.headers["x-sweep-token"] !== expected) {
      res.status(401).json({ error: "bad sweep token" });
      return;
    }

    try {
      const cutoff = Timestamp.fromMillis(Date.now() - PRESENCE_TTL_MS);
      // Collection-group query: needs the COLLECTION_GROUP index override on
      // presence.lastSeen (see firestore.indexes.json) in production.
      const stale = await db
        .collectionGroup("presence")
        .where("lastSeen", "<", cutoff)
        .get();
      let deleted = 0;
      for (let i = 0; i < stale.docs.length; i += BATCH_LIMIT) {
        const batch = db.batch();
        for (const doc of stale.docs.slice(i, i + BATCH_LIMIT)) {
          batch.delete(doc.ref);
          deleted++;
        }
        await batch.commit();
      }
      res.json({ deleted });
    } catch (err) {
      console.error("presence sweep failed", err);
      res.status(500).json({ error: "internal error" });
    }
  });

  // Mounted at both / and /api: Firebase Hosting's `/api/**` rewrite (and the
  // Vite dev proxy) forward the full path including the /api prefix, while
  // direct probes (e.g. Cloud Run health checks) hit the bare path.
  app.use("/", api);
  app.use("/api", api);

  return app;
}
