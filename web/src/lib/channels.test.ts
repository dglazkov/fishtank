import { beforeEach, expect, test, vi } from "vitest";
import type { Firestore } from "firebase/firestore";

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  doc: vi.fn((_db: unknown, ...segments: string[]) => ({
    path: segments.join("/"),
  })),
  getDoc: vi.fn(),
  onSnapshot: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn(),
  serverTimestamp: vi.fn(() => "SERVER_TIMESTAMP"),
  setDoc: vi.fn(),
}));

import { doc, getDoc, setDoc } from "firebase/firestore";
import { joinChannel } from "./channels";

const db = {} as Firestore;
const getDocMock = vi.mocked(getDoc);
const setDocMock = vi.mocked(setDoc);

beforeEach(() => {
  vi.clearAllMocks();
});

test("joinChannel writes a merge upsert to the member doc when absent", async () => {
  getDocMock.mockResolvedValue({ exists: () => false } as never);

  await joinChannel(db, "chan1", "uid1", "Ada");

  expect(doc).toHaveBeenCalledWith(db, "channels", "chan1", "members", "uid1");
  expect(setDocMock).toHaveBeenCalledTimes(1);
  const [ref, data, options] = setDocMock.mock.calls[0];
  expect(ref).toEqual({ path: "channels/chan1/members/uid1" });
  expect(data).toEqual({ displayName: "Ada", joinedAt: "SERVER_TIMESTAMP" });
  expect(options).toEqual({ merge: true });
});

test("joinChannel skips the write when already a member", async () => {
  getDocMock.mockResolvedValue({ exists: () => true } as never);

  await joinChannel(db, "chan1", "uid1", "Ada");

  expect(setDocMock).not.toHaveBeenCalled();
});
