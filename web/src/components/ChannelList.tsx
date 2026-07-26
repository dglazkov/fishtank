import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { db } from "../lib/firebase";
import { subscribeToChannels, type Channel } from "../lib/channels";

interface ChannelListProps {
  /** Called when a channel is clicked (e.g. to close a mobile sidebar). */
  onNavigate?: () => void;
}

export function ChannelList({ onNavigate }: ChannelListProps) {
  const [channels, setChannels] = useState<Channel[] | null>(null);

  useEffect(() => subscribeToChannels(db, setChannels), []);

  if (channels === null) {
    return <p className="sidebar__empty">Loading…</p>;
  }
  if (channels.length === 0) {
    return <p className="sidebar__empty">No channels yet</p>;
  }

  return (
    <ul className="sidebar__list">
      {channels.map((channel) => (
        <li key={channel.id}>
          <NavLink
            to={`/c/${channel.id}`}
            className={({ isActive }) =>
              `sidebar__channel${isActive ? " sidebar__channel--active" : ""}`
            }
            onClick={onNavigate}
          >
            <span aria-hidden="true">#</span> {channel.name}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}
