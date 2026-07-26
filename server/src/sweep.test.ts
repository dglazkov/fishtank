import { Timestamp } from "firebase-admin/firestore";
import request from "supertest";
import { afterEach, expect, test } from "vitest";
import { createApp } from "./app.js";
import { db } from "./firebase.js";

const app = createApp();
const TOKEN = "test-sweep-token";

afterEach(() => {
  delete process.env.SWEEP_TOKEN;
});

test("sweep → 503 when SWEEP_TOKEN is unset", async () => {
  delete process.env.SWEEP_TOKEN;
  const res = await request(app).post("/api/presence/sweep");
  expect(res.status).toBe(503);
});

test("sweep → 401 on token mismatch", async () => {
  process.env.SWEEP_TOKEN = TOKEN;
  const res = await request(app)
    .post("/api/presence/sweep")
    .set("x-sweep-token", "wrong");
  expect(res.status).toBe(401);
});

test("sweep deletes only stale presence docs", async () => {
  process.env.SWEEP_TOKEN = TOKEN;

  const staleRef = db.doc("channels/sweep-chan/presence/stale-user");
  const freshRef = db.doc("channels/sweep-chan/presence/fresh-user");
  await staleRef.set({
    displayName: "Stale",
    lastSeen: Timestamp.fromMillis(Date.now() - 5 * 60_000),
  });
  await freshRef.set({
    displayName: "Fresh",
    lastSeen: Timestamp.now(),
  });

  const res = await request(app)
    .post("/api/presence/sweep")
    .set("x-sweep-token", TOKEN);
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ deleted: 1 });

  expect((await staleRef.get()).exists).toBe(false);
  expect((await freshRef.get()).exists).toBe(true);
});
