import { expect, test } from "vitest";
import {
  isOnline,
  ONLINE_WINDOW_MS,
  onlineUids,
  type PresenceEntry,
} from "./presence";

const NOW = Date.UTC(2026, 0, 15, 12, 0, 0);

test("missing presence doc is offline", () => {
  expect(isOnline(undefined, NOW)).toBe(false);
});

test("pending serverTimestamp (null lastSeen) counts as online", () => {
  expect(isOnline(null, NOW)).toBe(true);
});

test("lastSeen within the 60s window is online", () => {
  expect(isOnline(new Date(NOW), NOW)).toBe(true);
  expect(isOnline(new Date(NOW - 1_000), NOW)).toBe(true);
  expect(isOnline(new Date(NOW - ONLINE_WINDOW_MS + 1), NOW)).toBe(true);
});

test("stale lastSeen is offline even if the sweeper hasn't run", () => {
  // The server sweep threshold is 90s; docs between 60s and 90s old still
  // exist but must read as offline — correctness never depends on the sweep.
  expect(isOnline(new Date(NOW - ONLINE_WINDOW_MS), NOW)).toBe(false);
  expect(isOnline(new Date(NOW - 75_000), NOW)).toBe(false);
  expect(isOnline(new Date(NOW - 10 * 60_000), NOW)).toBe(false);
});

test("onlineUids partitions fresh from stale entries", () => {
  const entries: PresenceEntry[] = [
    { uid: "fresh", displayName: "Fresh", lastSeen: new Date(NOW - 5_000) },
    { uid: "pending", displayName: "Pending", lastSeen: null },
    { uid: "stale", displayName: "Stale", lastSeen: new Date(NOW - 120_000) },
  ];
  expect(onlineUids(entries, NOW)).toEqual(new Set(["fresh", "pending"]));
});
