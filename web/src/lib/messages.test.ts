import { beforeEach, expect, test, vi } from "vitest";
import type { Firestore, QueryDocumentSnapshot } from "firebase/firestore";

vi.mock("firebase/firestore", () => ({
  addDoc: vi.fn(),
  collection: vi.fn((_db: unknown, ...segments: string[]) => ({
    path: segments.join("/"),
  })),
  deleteDoc: vi.fn(),
  doc: vi.fn((_db: unknown, ...segments: string[]) => ({
    path: segments.join("/"),
  })),
  getDocs: vi.fn(),
  limit: vi.fn((n: number) => ({ limit: n })),
  onSnapshot: vi.fn(),
  orderBy: vi.fn((field: string, dir: string) => ({ field, dir })),
  query: vi.fn((...parts: unknown[]) => ({ parts })),
  serverTimestamp: vi.fn(() => "SERVER_TIMESTAMP"),
  startAfter: vi.fn((cursor: unknown) => ({ startAfter: cursor })),
}));

import { addDoc, deleteDoc, getDocs, onSnapshot } from "firebase/firestore";
import {
  deleteMessage,
  fetchOlderMessages,
  formatRelativeTime,
  groupMessages,
  MESSAGE_MAX_LENGTH,
  MESSAGE_PAGE_SIZE,
  sendMessage,
  subscribeToLatestMessages,
  type Message,
} from "./messages";

const db = {} as Firestore;
const addDocMock = vi.mocked(addDoc);
const deleteDocMock = vi.mocked(deleteDoc);
const getDocsMock = vi.mocked(getDocs);
const onSnapshotMock = vi.mocked(onSnapshot);

beforeEach(() => {
  vi.clearAllMocks();
});

function fakeDoc(
  id: string,
  data: Record<string, unknown>,
  pending = false,
): QueryDocumentSnapshot {
  return {
    id,
    data: () => data,
    metadata: { hasPendingWrites: pending },
  } as unknown as QueryDocumentSnapshot;
}

function fakeTimestamp(ms: number) {
  return { toDate: () => new Date(ms) };
}

// ---------- sendMessage ----------

test("sendMessage writes trimmed text with serverTimestamp to the channel", async () => {
  await sendMessage(db, "chan1", "uid1", "Ada", "  hello there  ");

  expect(addDocMock).toHaveBeenCalledTimes(1);
  const [ref, data] = addDocMock.mock.calls[0];
  expect(ref).toEqual({ path: "channels/chan1/messages" });
  expect(data).toEqual({
    text: "hello there",
    authorId: "uid1",
    authorName: "Ada",
    createdAt: "SERVER_TIMESTAMP",
  });
});

test("sendMessage skips empty and whitespace-only text", async () => {
  await sendMessage(db, "chan1", "uid1", "Ada", "");
  await sendMessage(db, "chan1", "uid1", "Ada", "   \n  ");
  expect(addDocMock).not.toHaveBeenCalled();
});

test("sendMessage skips text over the max length", async () => {
  await sendMessage(db, "chan1", "uid1", "Ada", "x".repeat(MESSAGE_MAX_LENGTH + 1));
  expect(addDocMock).not.toHaveBeenCalled();

  await sendMessage(db, "chan1", "uid1", "Ada", "x".repeat(MESSAGE_MAX_LENGTH));
  expect(addDocMock).toHaveBeenCalledTimes(1);
});

// ---------- deleteMessage ----------

test("deleteMessage deletes the message doc", async () => {
  await deleteMessage(db, "chan1", "msg1");
  expect(deleteDocMock).toHaveBeenCalledWith({
    path: "channels/chan1/messages/msg1",
  });
});

// ---------- subscribeToLatestMessages ----------

test("subscribe reverses the newest-first page and reports cursor + hasMore", () => {
  let received: unknown;
  onSnapshotMock.mockImplementation(((_q: unknown, cb: (snap: unknown) => void) => {
    cb({
      docs: [
        fakeDoc("b", {
          text: "second",
          authorId: "u1",
          authorName: "Ada",
          createdAt: fakeTimestamp(2000),
        }),
        fakeDoc("a", {
          text: "first",
          authorId: "u1",
          authorName: "Ada",
          createdAt: fakeTimestamp(1000),
        }),
      ],
    });
    return () => {};
  }) as never);

  subscribeToLatestMessages(db, "chan1", (page) => {
    received = page;
  });

  const page = received as {
    messages: Message[];
    oldestDoc: { id: string };
    hasMore: boolean;
  };
  expect(page.messages.map((m) => m.id)).toEqual(["a", "b"]);
  expect(page.messages[0].text).toBe("first");
  expect(page.messages[0].createdAt.getTime()).toBe(1000);
  expect(page.oldestDoc.id).toBe("a");
  expect(page.hasMore).toBe(false);
});

test("subscribe falls back to local time for pending server timestamps", () => {
  let received: { messages: Message[] } | undefined;
  const before = Date.now();
  onSnapshotMock.mockImplementation(((_q: unknown, cb: (snap: unknown) => void) => {
    cb({
      docs: [
        fakeDoc(
          "p",
          { text: "hi", authorId: "u1", authorName: "Ada", createdAt: null },
          true,
        ),
      ],
    });
    return () => {};
  }) as never);

  subscribeToLatestMessages(db, "chan1", (page) => {
    received = page;
  });

  const msg = received!.messages[0];
  expect(msg.pending).toBe(true);
  expect(msg.createdAt.getTime()).toBeGreaterThanOrEqual(before);
  expect(msg.createdAt.getTime()).toBeLessThanOrEqual(Date.now());
});

test("subscribe reports hasMore when the page is full", () => {
  let received: { hasMore: boolean } | undefined;
  const docs = Array.from({ length: MESSAGE_PAGE_SIZE }, (_, i) =>
    fakeDoc(`m${i}`, {
      text: `msg ${i}`,
      authorId: "u1",
      authorName: "Ada",
      createdAt: fakeTimestamp(1000 + i),
    }),
  );
  onSnapshotMock.mockImplementation(((_q: unknown, cb: (snap: unknown) => void) => {
    cb({ docs });
    return () => {};
  }) as never);

  subscribeToLatestMessages(db, "chan1", (page) => {
    received = page;
  });

  expect(received!.hasMore).toBe(true);
});

// ---------- fetchOlderMessages ----------

test("fetchOlderMessages returns the older page oldest-first", async () => {
  const cursor = fakeDoc("cursor", {});
  getDocsMock.mockResolvedValue({
    docs: [
      fakeDoc("y", {
        text: "younger",
        authorId: "u1",
        authorName: "Ada",
        createdAt: fakeTimestamp(500),
      }),
      fakeDoc("x", {
        text: "older",
        authorId: "u1",
        authorName: "Ada",
        createdAt: fakeTimestamp(400),
      }),
    ],
  } as never);

  const page = await fetchOlderMessages(db, "chan1", cursor);

  expect(page.messages.map((m) => m.id)).toEqual(["x", "y"]);
  expect(page.oldestDoc?.id).toBe("x");
  expect(page.hasMore).toBe(false);
});

// ---------- groupMessages ----------

function msg(
  id: string,
  authorId: string,
  createdAtMs: number,
  authorName = authorId,
): Message {
  return {
    id,
    text: `text-${id}`,
    authorId,
    authorName,
    createdAt: new Date(createdAtMs),
    pending: false,
  };
}

test("groupMessages groups consecutive messages by the same author", () => {
  const groups = groupMessages([
    msg("1", "alice", 0),
    msg("2", "alice", 1000),
    msg("3", "bob", 2000),
    msg("4", "alice", 3000),
  ]);

  expect(groups.map((g) => g.authorId)).toEqual(["alice", "bob", "alice"]);
  expect(groups[0].messages.map((m) => m.id)).toEqual(["1", "2"]);
  expect(groups[1].messages.map((m) => m.id)).toEqual(["3"]);
  expect(groups[2].messages.map((m) => m.id)).toEqual(["4"]);
});

test("groupMessages starts a new group after a long gap", () => {
  const groups = groupMessages([
    msg("1", "alice", 0),
    msg("2", "alice", 10 * 60 * 1000),
  ]);

  expect(groups).toHaveLength(2);
});

test("groupMessages handles the empty list", () => {
  expect(groupMessages([])).toEqual([]);
});

// ---------- formatRelativeTime ----------

test("formatRelativeTime buckets", () => {
  const now = new Date("2026-01-15T12:00:00Z");
  expect(formatRelativeTime(new Date("2026-01-15T11:59:40Z"), now)).toBe("just now");
  expect(formatRelativeTime(new Date("2026-01-15T11:55:00Z"), now)).toBe("5m ago");
  expect(formatRelativeTime(new Date("2026-01-15T09:00:00Z"), now)).toBe("3h ago");
  expect(formatRelativeTime(new Date("2026-01-13T12:00:00Z"), now)).toBe("2d ago");
  const old = new Date("2025-12-01T12:00:00Z");
  expect(formatRelativeTime(old, now)).toBe(old.toLocaleDateString());
});
