// @vitest-environment node
//
// Integration tests for src/lib/messages.ts against the Firestore emulator.
// Requires the auth + firestore emulators (root `npm test` runs the whole
// suite inside `firebase emulators:exec`, matching rules-tests).
import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import {
  connectAuthEmulator,
  getAuth,
  signInAnonymously,
} from "firebase/auth";
import {
  connectFirestoreEmulator,
  getFirestore,
  type Firestore,
} from "firebase/firestore";
import { afterAll, beforeAll, expect, test } from "vitest";
import {
  deleteMessage,
  fetchOlderMessages,
  MESSAGE_PAGE_SIZE,
  sendMessage,
  subscribeToLatestMessages,
  type MessagePage,
} from "./messages";

let app: FirebaseApp;
let db: Firestore;
let uid: string;

// Unique per run so we never collide with other emulator-backed suites.
const runId = `msg-test-${Date.now()}`;

beforeAll(async () => {
  app = initializeApp(
    { apiKey: "demo-api-key", projectId: "demo-fishbowl" },
    `messages-test-${Date.now()}`,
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

function waitForPage(
  channelId: string,
  predicate: (page: MessagePage) => boolean,
): Promise<MessagePage> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      unsub();
      reject(new Error("timed out waiting for message snapshot"));
    }, 10_000);
    const unsub = subscribeToLatestMessages(db, channelId, (page) => {
      if (predicate(page)) {
        clearTimeout(timer);
        unsub();
        resolve(page);
      }
    });
  });
}

test("send, live subscribe, and delete round-trip", async () => {
  const channelId = `${runId}-roundtrip`;

  await sendMessage(db, channelId, uid, "Ada", "first");
  await sendMessage(db, channelId, uid, "Ada", "second");
  await sendMessage(db, channelId, uid, "Ada", "third");

  const page = await waitForPage(channelId, (p) => p.messages.length === 3);
  expect(page.messages.map((m) => m.text)).toEqual(["first", "second", "third"]);
  expect(page.hasMore).toBe(false);
  const first = page.messages[0];
  expect(first.authorId).toBe(uid);
  expect(first.authorName).toBe("Ada");
  expect(first.pending).toBe(false);
  expect(first.createdAt.getTime()).toBeGreaterThan(0);
  // Server timestamps must be strictly ordered for sequential sends.
  expect(page.messages[1].createdAt.getTime()).toBeGreaterThanOrEqual(
    first.createdAt.getTime(),
  );

  // Delete the middle message; the live window converges to the other two.
  await deleteMessage(db, channelId, page.messages[1].id);
  const after = await waitForPage(channelId, (p) => p.messages.length === 2);
  expect(after.messages.map((m) => m.text)).toEqual(["first", "third"]);
}, 30_000);

test("newest page is capped at 50 and older pages fetch backwards", async () => {
  const channelId = `${runId}-paging`;
  const total = MESSAGE_PAGE_SIZE + 10;

  for (let i = 1; i <= total; i++) {
    await sendMessage(db, channelId, uid, "Ada", `msg ${i}`);
  }

  const page = await waitForPage(
    channelId,
    (p) => p.messages.length === MESSAGE_PAGE_SIZE && !p.messages.some((m) => m.pending),
  );
  expect(page.hasMore).toBe(true);
  expect(page.messages[0].text).toBe(`msg ${total - MESSAGE_PAGE_SIZE + 1}`);
  expect(page.messages[page.messages.length - 1].text).toBe(`msg ${total}`);

  expect(page.oldestDoc).not.toBeNull();
  const older = await fetchOlderMessages(db, channelId, page.oldestDoc!);
  expect(older.messages.map((m) => m.text)).toEqual(
    Array.from({ length: 10 }, (_, i) => `msg ${i + 1}`),
  );
  expect(older.hasMore).toBe(false);
  expect(older.oldestDoc?.id).toBe(older.messages[0].id);
}, 60_000);
