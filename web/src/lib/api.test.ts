import { afterEach, expect, test, vi } from "vitest";
import { createChannel, NAME_TAKEN_ERROR } from "./api";

const getIdToken = vi.fn(async () => "test-token");

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function stubFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

test("createChannel POSTs the name with a bearer token and returns the new channel", async () => {
  const fetchMock = stubFetch(201, { id: "abc123", name: "general" });

  const result = await createChannel("general", getIdToken);

  expect(result).toEqual({ ok: true, id: "abc123", name: "general" });
  expect(fetchMock).toHaveBeenCalledWith("/api/channels", {
    method: "POST",
    headers: {
      Authorization: "Bearer test-token",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ name: "general" }),
  });
});

test("createChannel maps 409 to a friendly name-taken error", async () => {
  stubFetch(409, { error: "name taken" });
  const result = await createChannel("general", getIdToken);
  expect(result).toEqual({ ok: false, error: NAME_TAKEN_ERROR });
});

test("createChannel surfaces the server's 400 validation message", async () => {
  stubFetch(400, { error: "name must be 3-40 characters" });
  const result = await createChannel("!", getIdToken);
  expect(result).toEqual({ ok: false, error: "name must be 3-40 characters" });
});

test("createChannel falls back to a generic message on malformed 400", async () => {
  const fetchMock = vi.fn(async () => new Response("nope", { status: 400 }));
  vi.stubGlobal("fetch", fetchMock);
  const result = await createChannel("!", getIdToken);
  expect(result).toEqual({ ok: false, error: "That name isn't valid." });
});

test("createChannel handles unexpected statuses and network failures", async () => {
  stubFetch(500, { error: "internal error" });
  expect((await createChannel("general", getIdToken)).ok).toBe(false);

  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new TypeError("failed to fetch");
    }),
  );
  const result = await createChannel("general", getIdToken);
  expect(result).toEqual({ ok: false, error: "Network error — please try again." });
});
