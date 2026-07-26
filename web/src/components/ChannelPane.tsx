import { useEffect, useState } from "react";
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
import { Avatar } from "./Avatar";
import { MessageStream } from "./MessageStream";

export function ChannelPane() {
  const { channelId } = useParams();
  const { user, profile } = useAuth();
  // undefined = loading, null = not found.
  const [channel, setChannel] = useState<Channel | null | undefined>(undefined);
  const [members, setMembers] = useState<Member[]>([]);
  const [membersOpen, setMembersOpen] = useState(false);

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

  // Joining a channel = visiting it. Only upsert once the channel is known
  // to exist, so bogus URLs don't create orphan member docs.
  const displayName = profile?.displayName ?? user?.displayName ?? "Someone";
  useEffect(() => {
    if (!channelId || !user || !channel) return;
    void joinChannel(db, channelId, user.uid, displayName).catch((err) => {
      console.error("failed to join channel", err);
    });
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
          <ul className="members__list">
            {members.map((member) => (
              <li key={member.uid} className="members__item">
                <Avatar uid={member.uid} displayName={member.displayName} size={28} />
                <span className="members__name">{member.displayName}</span>
              </li>
            ))}
          </ul>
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
