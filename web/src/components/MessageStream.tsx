import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import { useAuth } from "../auth/context";
import { db } from "../lib/firebase";
import {
  deleteMessage,
  fetchOlderMessages,
  sendMessage,
  subscribeToLatestMessages,
  type Message,
  type MessagePage,
} from "../lib/messages";
import { MessageInput } from "./MessageInput";
import { MessageList } from "./MessageList";
import { useToast } from "./Toast";

/** How close to the bottom (px) counts as "at the bottom" for auto-scroll. */
const NEAR_BOTTOM_PX = 120;

interface MessageStreamProps {
  channelId: string;
  channelName: string;
}

export function MessageStream({ channelId, channelName }: MessageStreamProps) {
  const { user, profile } = useAuth();
  const { showError } = useToast();
  // Live window over the newest page, kept in sync by onSnapshot.
  const [live, setLive] = useState<MessagePage | null>(null);
  // Older pages fetched on demand, plus messages that slid out of the live
  // window as new ones arrived (so history doesn't vanish mid-scroll).
  const [older, setOlder] = useState<Message[]>([]);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const prevWindowRef = useRef<Message[]>([]);
  const cursorInitRef = useRef(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  // Distance from the bottom recorded before a prepend, so we can restore
  // the visual scroll position after older messages are inserted above.
  const prependAnchorRef = useRef<number | null>(null);

  useEffect(() => {
    setLive(null);
    setOlder([]);
    setCursor(null);
    setHasOlder(false);
    prevWindowRef.current = [];
    cursorInitRef.current = false;
    nearBottomRef.current = true;

    return subscribeToLatestMessages(db, channelId, (page) => {
      // When a new message arrives, the oldest message in the 50-doc window
      // slides out of the snapshot. Keep it around in `older` so it doesn't
      // disappear from view. (Deletes refill the window from older docs, so
      // a deleted message is never older than the new window's oldest.)
      const prev = prevWindowRef.current;
      const newIds = new Set(page.messages.map((m) => m.id));
      const oldest = page.messages[0];
      const slidOut = prev.filter(
        (m) =>
          !newIds.has(m.id) &&
          !m.pending &&
          oldest !== undefined &&
          m.createdAt.getTime() < oldest.createdAt.getTime(),
      );
      prevWindowRef.current = page.messages;
      if (slidOut.length > 0) {
        setOlder((current) => {
          const known = new Set(current.map((m) => m.id));
          return [...current, ...slidOut.filter((m) => !known.has(m.id))];
        });
      }
      setLive(page);
      if (!cursorInitRef.current) {
        cursorInitRef.current = true;
        setCursor(page.oldestDoc);
        setHasOlder(page.hasMore);
      }
    });
  }, [channelId]);

  const messages = useMemo(() => {
    const liveMessages = live?.messages ?? [];
    const liveIds = new Set(liveMessages.map((m) => m.id));
    const front = older
      .filter((m) => !liveIds.has(m.id))
      .sort(
        (a, b) =>
          a.createdAt.getTime() - b.createdAt.getTime() ||
          a.id.localeCompare(b.id),
      );
    return [...front, ...liveMessages];
  }, [older, live]);

  const onScroll = () => {
    const el = bodyRef.current;
    if (!el) return;
    nearBottomRef.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  };

  // Auto-scroll: pin to bottom on new messages only when already near the
  // bottom; after a prepend, keep the previously visible messages in place.
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    if (prependAnchorRef.current !== null) {
      el.scrollTop = el.scrollHeight - prependAnchorRef.current;
      prependAnchorRef.current = null;
    } else if (nearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  const loadOlder = async () => {
    if (!cursor || loadingOlder) return;
    setLoadingOlder(true);
    const el = bodyRef.current;
    prependAnchorRef.current = el ? el.scrollHeight - el.scrollTop : null;
    try {
      const page = await fetchOlderMessages(db, channelId, cursor);
      setOlder((current) => {
        const known = new Set(current.map((m) => m.id));
        return [...page.messages.filter((m) => !known.has(m.id)), ...current];
      });
      if (page.oldestDoc) setCursor(page.oldestDoc);
      setHasOlder(page.hasMore);
    } catch (err) {
      console.error("failed to load older messages", err);
      showError("Couldn't load older messages. Try again.");
      prependAnchorRef.current = null;
    } finally {
      setLoadingOlder(false);
    }
  };

  const send = (text: string) => {
    if (!user) return;
    const authorName = profile?.displayName ?? user.displayName ?? "Someone";
    // Always follow your own message to the bottom.
    nearBottomRef.current = true;
    void sendMessage(db, channelId, user.uid, authorName, text).catch((err) => {
      console.error("failed to send message", err);
      showError("Your message didn't send. Check your connection and try again.");
    });
  };

  const remove = (messageId: string) => {
    void deleteMessage(db, channelId, messageId).catch((err) => {
      console.error("failed to delete message", err);
      showError("Couldn't delete that message.");
    });
  };

  return (
    <div className="stream">
      <div className="stream__scroll" ref={bodyRef} onScroll={onScroll}>
        {live === null ? (
          <div className="messages messages--empty">
            <p className="pane__placeholder" role="status">
              Loading messages…
            </p>
          </div>
        ) : (
          <MessageList
            messages={messages}
            currentUid={user?.uid ?? null}
            hasOlder={hasOlder}
            loadingOlder={loadingOlder}
            onLoadOlder={() => void loadOlder()}
            onDelete={remove}
          />
        )}
      </div>
      <MessageInput
        channelName={channelName}
        onSend={send}
        disabled={!user}
      />
    </div>
  );
}
