import request from "supertest";
import { beforeAll, expect, test } from "vitest";
import { createApp } from "./app.js";
import { db } from "./firebase.js";
import { signUp } from "./test-utils.js";

const app = createApp();

let uid: string;
let idToken: string;

beforeAll(async () => {
  ({ uid, idToken } = await signUp("Channel Tester"));
});

test("POST /api/channels without token → 401", async () => {
  const res = await request(app).post("/api/channels").send({ name: "no-auth" });
  expect(res.status).toBe(401);
  expect(res.body.error).toBeDefined();
});

test("POST /api/channels with garbage token → 401", async () => {
  const res = await request(app)
    .post("/api/channels")
    .set("Authorization", "Bearer not-a-real-token")
    .send({ name: "bad-auth" });
  expect(res.status).toBe(401);
});

test("POST /api/channels happy path → 201 and both docs exist", async () => {
  const res = await request(app)
    .post("/api/channels")
    .set("Authorization", `Bearer ${idToken}`)
    .send({ name: "  Fish Talk  " });
  expect(res.status).toBe(201);
  expect(res.body).toEqual({ id: expect.any(String), name: "Fish Talk" });

  const channel = await db.doc(`channels/${res.body.id}`).get();
  expect(channel.exists).toBe(true);
  expect(channel.data()).toMatchObject({
    name: "Fish Talk",
    nameLower: "fish talk",
    createdBy: uid,
  });
  expect(channel.get("createdAt")).toBeTruthy();

  const slug = await db.doc("channelSlugs/fish talk").get();
  expect(slug.exists).toBe(true);
  expect(slug.data()).toEqual({ channelId: res.body.id });
});

test("duplicate name is rejected case-insensitively → 409", async () => {
  const first = await request(app)
    .post("/api/channels")
    .set("Authorization", `Bearer ${idToken}`)
    .send({ name: "General" });
  expect(first.status).toBe(201);

  const dupe = await request(app)
    .post("/api/channels")
    .set("Authorization", `Bearer ${idToken}`)
    .send({ name: "general" });
  expect(dupe.status).toBe(409);
  expect(dupe.body).toEqual({ error: "name taken" });
});

test.each([
  ["missing", undefined],
  ["non-string", 42],
  ["too short", "ab"],
  ["too long", "x".repeat(41)],
  ["bad leading char", "-general"],
  ["illegal chars", "gen#ral!"],
  ["whitespace only", "   "],
])("invalid name (%s) → 400", async (_label, name) => {
  const res = await request(app)
    .post("/api/channels")
    .set("Authorization", `Bearer ${idToken}`)
    .send({ name });
  expect(res.status).toBe(400);
  expect(res.body.error).toBeDefined();
});
