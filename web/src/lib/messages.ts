import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  type Firestore,
  type QueryDocumentSnapshot,
  type Timestamp,
  type Unsubscribe,
} from "firebase/firestore";

export const MESSAGE_PAGE_SIZE = 50;
export const MESSAGE_MAX_LENGTH = 2000;

export interface Message {
  id: string;
  text: string;
  authorId: string;
  authorName: string;
  /**
   * Local time is used as a fallback while the server timestamp is still
   * pending (latency-compensated writes see `createdAt == null`).
   */
  createdAt: Date;
  /** True while the write hasn't been acknowledged by the server yet. */
  pending: boolean;
}

export interface MessagePage {
  /** Oldest-first (ready to render top-to-bottom). */
  messages: Message[];
  /** Cursor for {@link fetchOlderMessages}; null when the page is empty. */
  oldestDoc: QueryDocumentSnapshot | null;
  /** Whether an older page may exist. */
  hasMore: boolean;
}

function toMessage(d: QueryDocumentSnapshot): Message {
  const data = d.data();
  // serverTimestamp() resolves to null in latency-compensated local
  // snapshots; fall back to local time until the server ack arrives.
  const ts = data.createdAt as Timestamp | null;
  return {
    id: d.id,
    text: (data.text as string) ?? "",
    authorId: (data.authorId as string) ?? "",
    authorName: (data.authorName as string) ?? "Someone",
    createdAt: ts ? ts.toDate() : new Date(),
    pending: d.metadata.hasPendingWrites,
  };
}

function pageFromDocs(docs: QueryDocumentSnapshot[]): MessagePage {
  return {
    // Query is newest-first; reverse so callers render oldest at the top.
    messages: docs.map(toMessage).reverse(),
    oldestDoc: docs.length > 0 ? docs[docs.length - 1] : null,
    hasMore: docs.length >= MESSAGE_PAGE_SIZE,
  };
}

/** Live window over the newest {@link MESSAGE_PAGE_SIZE} messages. */
export function subscribeToLatestMessages(
  db: Firestore,
  channelId: string,
  onChange: (page: MessagePage) => void,
): Unsubscribe {
  const q = query(
    collection(db, "channels", channelId, "messages"),
    orderBy("createdAt", "desc"),
    limit(MESSAGE_PAGE_SIZE),
  );
  return onSnapshot(q, (snap) => onChange(pageFromDocs(snap.docs)));
}

/** One-shot fetch of the page older than `cursor` (a doc from a prior page). */
export async function fetchOlderMessages(
  db: Firestore,
  channelId: string,
  cursor: QueryDocumentSnapshot,
): Promise<MessagePage> {
  const q = query(
    collection(db, "channels", channelId, "messages"),
    orderBy("createdAt", "desc"),
    startAfter(cursor),
    limit(MESSAGE_PAGE_SIZE),
  );
  const snap = await getDocs(q);
  return pageFromDocs(snap.docs);
}

/**
 * Sends a message. Trims the text; silently no-ops on empty or over-long
 * input (the UI disables sending in those cases anyway).
 */
export async function sendMessage(
  db: Firestore,
  channelId: string,
  uid: string,
  authorName: string,
  text: string,
): Promise<void> {
  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed.length > MESSAGE_MAX_LENGTH) return;
  await addDoc(collection(db, "channels", channelId, "messages"), {
    text: trimmed,
    authorId: uid,
    authorName,
    createdAt: serverTimestamp(),
  });
}

/** Deletes a message. Rules only allow deleting your own. */
export async function deleteMessage(
  db: Firestore,
  channelId: string,
  messageId: string,
): Promise<void> {
  await deleteDoc(doc(db, "channels", channelId, "messages", messageId));
}

// ---------- Presentation helpers ----------

export interface MessageGroup {
  authorId: string;
  authorName: string;
  messages: Message[];
}

/** Consecutive messages from the same author within this window group together. */
const GROUP_WINDOW_MS = 5 * 60 * 1000;

/** Groups consecutive messages by the same author for compact rendering. */
export function groupMessages(messages: Message[]): MessageGroup[] {
  const groups: MessageGroup[] = [];
  let prev: Message | null = null;
  for (const message of messages) {
    const last = groups[groups.length - 1];
    if (
      last &&
      prev &&
      prev.authorId === message.authorId &&
      message.createdAt.getTime() - prev.createdAt.getTime() < GROUP_WINDOW_MS
    ) {
      last.messages.push(message);
    } else {
      groups.push({
        authorId: message.authorId,
        authorName: message.authorName,
        messages: [message],
      });
    }
    prev = message;
  }
  return groups;
}

/** Compact relative timestamp: "just now", "5m ago", "3h ago", "2d ago", date. */
export function formatRelativeTime(date: Date, now: Date = new Date()): string {
  const diff = now.getTime() - date.getTime();
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return "just now";
  if (diff < hour) return `${Math.floor(diff / minute)}m ago`;
  if (diff < day) return `${Math.floor(diff / hour)}h ago`;
  if (diff < 7 * day) return `${Math.floor(diff / day)}d ago`;
  return date.toLocaleDateString();
}
