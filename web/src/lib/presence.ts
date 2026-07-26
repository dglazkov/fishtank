import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Firestore,
  type Timestamp,
  type Unsubscribe,
} from "firebase/firestore";

/** How often the heartbeat re-upserts the presence doc. */
export const HEARTBEAT_INTERVAL_MS = 30_000;

/**
 * A user is "online" iff their presence doc's lastSeen is within this window.
 * The server-side sweep (`POST /api/presence/sweep`, 90s threshold) is hygiene
 * only — client correctness never depends on it.
 */
export const ONLINE_WINDOW_MS = 60_000;

export interface PresenceEntry {
  uid: string;
  displayName: string;
  /**
   * null while a latency-compensated serverTimestamp() write is still
   * pending (our own heartbeat before the server ack).
   */
  lastSeen: Date | null;
}

export type StopPresence = () => void;

// Only one heartbeat may run at a time; starting a new one stops the old
// (switching channels moves your presence rather than duplicating it).
let activeStop: StopPresence | null = null;

/**
 * Starts a presence heartbeat for channels/{channelId}/presence/{uid}:
 * writes `{displayName, lastSeen: serverTimestamp()}` immediately, then
 * re-upserts every {@link HEARTBEAT_INTERVAL_MS}. The returned `stop()`
 * clears the interval and best-effort deletes the presence doc (the 60s
 * freshness window covers missed cleanups).
 */
export function startPresence(
  db: Firestore,
  channelId: string,
  uid: string,
  displayName: string,
  intervalMs: number = HEARTBEAT_INTERVAL_MS,
): StopPresence {
  activeStop?.();

  const ref = doc(db, "channels", channelId, "presence", uid);
  const beat = () =>
    setDoc(ref, { displayName, lastSeen: serverTimestamp() }).catch((err) => {
      console.error("presence heartbeat failed", err);
    });
  void beat();
  const timer = setInterval(() => void beat(), intervalMs);

  let stopped = false;
  const stop: StopPresence = () => {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    if (activeStop === stop) activeStop = null;
    // Best-effort: may race sign-out or a closing tab; freshness covers it.
    void deleteDoc(ref).catch(() => {});
  };
  activeStop = stop;
  return stop;
}

/** Live list of a channel's presence docs. */
export function subscribeToPresence(
  db: Firestore,
  channelId: string,
  onChange: (entries: PresenceEntry[]) => void,
): Unsubscribe {
  const ref = collection(db, "channels", channelId, "presence");
  return onSnapshot(ref, (snap) => {
    onChange(
      snap.docs.map((d) => {
        const data = d.data();
        const ts = data.lastSeen as Timestamp | null;
        return {
          uid: d.id,
          displayName: (data.displayName as string) ?? "Someone",
          lastSeen: ts ? ts.toDate() : null,
        };
      }),
    );
  });
}

/**
 * Client freshness predicate: online iff the presence doc exists
 * (`lastSeen !== undefined`) and lastSeen is within {@link ONLINE_WINDOW_MS}.
 * A null lastSeen is a pending local serverTimestamp() write, which is by
 * definition fresh. Stale docs the sweeper hasn't deleted yet are ignored.
 */
export function isOnline(
  lastSeen: Date | null | undefined,
  nowMs: number,
): boolean {
  if (lastSeen === undefined) return false;
  if (lastSeen === null) return true;
  return nowMs - lastSeen.getTime() < ONLINE_WINDOW_MS;
}

/** The set of uids currently online, per {@link isOnline}. */
export function onlineUids(
  entries: PresenceEntry[],
  nowMs: number,
): Set<string> {
  return new Set(
    entries.filter((e) => isOnline(e.lastSeen, nowMs)).map((e) => e.uid),
  );
}
