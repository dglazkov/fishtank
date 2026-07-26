import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../auth/context";
import { db } from "../lib/firebase";
import {
  joinChannel,
  subscribeToChannel,
  subscribeToMembers,
  type Channel,
  type Member,
} from "../lib/channels";
import {
  onlineUids,
  startPresence,
  subscribeToPresence,
  type PresenceEntry,
  type StopPresence,
} from "../lib/presence";
import { MemberList } from "./MemberList";
import { MessageStream } from "./MessageStream";
import { useToast } from "./Toast";

/** How often online dots are re-evaluated so they decay without snapshots. */
const FRESHNESS_TICK_MS = 15_000;

export function ChannelPane() {
  const { channelId } = useParams();
  const { user, profile } = useAuth();
  const { showError } = useToast();
  // undefined = loading, null = not found.
  const [channel, setChannel] = useState<Channel | null | undefined>(undefined);
  const [members, setMembers] = useState<Member[]>([]);
  const [membersOpen, setMembersOpen] = useState(false);
  const [presence, setPresence] = useState<PresenceEntry[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!channelId) return;
    setChannel(undefined);
    return subscribeToChannel(db, channelId, setChannel);
  }, [channelId]);

  useEffect(() => {
    if (!channelId) return;
    setMembers([]);
    return subscribeToMembers(db, channelId, setMembers);
  }, [channelId]);

  useEffect(() => {
    if (!channelId) return;
    setPresence([]);
    return subscribeToPresence(db, channelId, setPresence);
  }, [channelId]);

  // Re-evaluate freshness periodically so online dots decay even when no new
  // presence snapshots arrive (e.g. a peer's tab died without cleanup).
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), FRESHNESS_TICK_MS);
    return () => clearInterval(timer);
  }, []);

  const online = useMemo(() => onlineUids(presence, nowMs), [presence, nowMs]);

  // Joining a channel = visiting it. Only upsert once the channel is known
  // to exist, so bogus URLs don't create orphan member docs.
  const displayName = profile?.displayName ?? user?.displayName ?? "Someone";
  useEffect(() => {
    if (!channelId || !user || !channel) return;
    void joinChannel(db, channelId, user.uid, displayName).catch((err) => {
      console.error("failed to join channel", err);
      showError("Couldn't join the channel. Check your connection.");
    });
  }, [channelId, user, channel, displayName, showError]);

  // Presence heartbeat: starts on mount/route change, stops on unmount,
  // sign-out (user becomes null → cleanup runs), and tab hide/close.
  // startPresence itself guarantees only one heartbeat runs at a time.
  useEffect(() => {
    if (!channelId || !user || !channel) return;
    let stop: StopPresence | null = startPresence(
      db,
      channelId,
      user.uid,
      displayName,
    );
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        // Best-effort; the 60s freshness window covers missed cleanups.
        stop?.();
        stop = null;
      } else if (!stop) {
        stop = startPresence(db, channelId, user.uid, displayName);
      }
    };
    const onPageHide = () => {
      stop?.();
      stop = null;
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      stop?.();
    };
  }, [channelId, user, channel, displayName]);

  if (channel === undefined) {
    return (
      <div className="pane pane--channel">
        <div className="pane__body pane__body--centered">
          <p className="pane__placeholder" role="status">
            Loading…
          </p>
        </div>
      </div>
    );
  }

  if (channel === null) {
    return (
      <div className="pane pane--channel">
        <div className="pane__body pane__body--centered">
          <div className="not-found">
            <p className="not-found__title">Channel not found</p>
            <p className="pane__placeholder">
              This channel may have been removed, or the link is wrong.
            </p>
            <Link className="not-found__home" to="/">
              Back to home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pane pane--channel">
      <header className="pane__header pane__header--channel">
        <h1 className="pane__title"># {channel.name}</h1>
        <span className="pane__online">
          {online.size} online
        </span>
        <button
          className="btn btn--ghost members-toggle"
          aria-expanded={membersOpen}
          onClick={() => setMembersOpen((open) => !open)}
        >
          {members.length} {members.length === 1 ? "member" : "members"}
        </button>
      </header>
      <div className="pane__split">
        <div className="pane__body pane__body--stream">
          <MessageStream channelId={channel.id} channelName={channel.name} />
        </div>
        <aside
          className={`members${membersOpen ? " members--open" : ""}`}
          aria-label="Members"
        >
          <h2 className="members__heading">Members</h2>
          <MemberList members={members} online={online} />
        </aside>
      </div>
    </div>
  );
}

export function HomePane() {
  return (
    <div className="pane pane--home">
      <div className="pane__body pane__body--centered">
        <p className="pane__placeholder">Pick a channel to start chatting.</p>
      </div>
    </div>
  );
}
