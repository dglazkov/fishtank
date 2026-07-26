// @vitest-environment node
//
// Integration tests for src/lib/presence.ts against the Firestore emulator.
// Requires the auth + firestore emulators (root `npm test` runs the whole
// suite inside `firebase emulators:exec`).
import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import {
  connectAuthEmulator,
  getAuth,
  signInAnonymously,
} from "firebase/auth";
import {
  connectFirestoreEmulator,
  doc,
  getDocFromServer,
  getFirestore,
  type Firestore,
  type Timestamp,
} from "firebase/firestore";
import { afterAll, beforeAll, expect, test } from "vitest";
import { startPresence } from "./presence";

let app: FirebaseApp;
let db: Firestore;
let uid: string;

// Unique per run so we never collide with other emulator-backed suites.
const runId = `presence-test-${Date.now()}`;

// Short heartbeat so tests don't wait 30s per beat.
const TEST_INTERVAL_MS = 300;

beforeAll(async () => {
  app = initializeApp(
    { apiKey: "demo-api-key", projectId: "demo-fishbowl" },
    `presence-test-${Date.now()}`,
  );
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://localhost:9099", { disableWarnings: true });
  db = getFirestore(app);
  connectFirestoreEmulator(db, "localhost", 8080);
  const cred = await signInAnonymously(auth);
  uid = cred.user.uid;
}, 30_000);

afterAll(async () => {
  await deleteApp(app);
});

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function lastSeenMs(channelId: string): Promise<number | null> {
  const snap = await getDocFromServer(
    doc(db, "channels", channelId, "presence", uid),
  );
  if (!snap.exists()) return null;
  const ts = snap.data().lastSeen as Timestamp | null;
  return ts ? ts.toMillis() : null;
}

async function waitFor<T>(
  fetch: () => Promise<T>,
  predicate: (value: T) => boolean,
  what: string,
): Promise<T> {
  const deadline = Date.now() + 10_000;
  for (;;) {
    const value = await fetch();
    if (predicate(value)) return value;
    if (Date.now() > deadline) {
      throw new Error(`timed out waiting for ${what}`);
    }
    await sleep(100);
  }
}

test("startPresence writes immediately and the heartbeat re-upserts", async () => {
  const channelId = `${runId}-heartbeat`;
  const stop = startPresence(db, channelId, uid, "Ada", TEST_INTERVAL_MS);
  try {
    const first = await waitFor(
      () => lastSeenMs(channelId),
      (ms) => ms !== null,
      "initial presence write",
    );
    const snap = await getDocFromServer(
      doc(db, "channels", channelId, "presence", uid),
    );
    expect(snap.data()?.displayName).toBe("Ada");

    // A later beat must advance the server timestamp.
    const advanced = await waitFor(
      () => lastSeenMs(channelId),
      (ms) => ms !== null && ms > first!,
      "heartbeat re-upsert",
    );
    expect(advanced!).toBeGreaterThan(first!);
  } finally {
    stop();
  }
}, 30_000);

test("stop() deletes the presence doc and halts further writes", async () => {
  const channelId = `${runId}-stop`;
  const stop = startPresence(db, channelId, uid, "Ada", TEST_INTERVAL_MS);
  await waitFor(
    () => lastSeenMs(channelId),
    (ms) => ms !== null,
    "initial presence write",
  );

  stop();
  await waitFor(
    () => lastSeenMs(channelId),
    (ms) => ms === null,
    "presence doc deletion",
  );

  // No heartbeat may fire after stop: across several would-be intervals the
  // doc must stay deleted.
  await sleep(TEST_INTERVAL_MS * 3);
  expect(await lastSeenMs(channelId)).toBeNull();

  // stop() is idempotent.
  stop();
}, 30_000);

test("starting presence in a new channel stops the old heartbeat", async () => {
  const oldChannel = `${runId}-switch-old`;
  const newChannel = `${runId}-switch-new`;

  startPresence(db, oldChannel, uid, "Ada", TEST_INTERVAL_MS);
  await waitFor(
    () => lastSeenMs(oldChannel),
    (ms) => ms !== null,
    "presence in old channel",
  );

  // Switching channels: the module-level guard stops the old heartbeat and
  // deletes its doc, so presence moves rather than duplicating.
  const stopNew = startPresence(db, newChannel, uid, "Ada", TEST_INTERVAL_MS);
  try {
    await waitFor(
      () => lastSeenMs(newChannel),
      (ms) => ms !== null,
      "presence in new channel",
    );
    await waitFor(
      () => lastSeenMs(oldChannel),
      (ms) => ms === null,
      "old channel presence removal",
    );
    await sleep(TEST_INTERVAL_MS * 3);
    expect(await lastSeenMs(oldChannel)).toBeNull();
    expect(await lastSeenMs(newChannel)).not.toBeNull();
  } finally {
    stopNew();
  }
}, 30_000);
