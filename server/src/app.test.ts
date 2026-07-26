import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "./app.js";

test("GET /healthz returns {ok:true}", async () => {
  const res = await request(createApp()).get("/healthz");
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ ok: true });
});

test("GET /api/healthz returns {ok:true} (hosting rewrite path)", async () => {
  const res = await request(createApp()).get("/api/healthz");
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ ok: true });
});
