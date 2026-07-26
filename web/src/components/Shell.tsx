import { useState } from "react";
import { Outlet, useParams } from "react-router-dom";
import { useAuth } from "../auth/context";
import { Avatar } from "./Avatar";
import { ChannelList } from "./ChannelList";
import { NewChannelForm } from "./NewChannelForm";

export function Shell() {
  const { user, profile, signOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { channelId } = useParams();

  if (!user) return null;
  const displayName = profile?.displayName ?? user.displayName ?? "Someone";

  return (
    <div className="shell">
      <header className="shell__topbar">
        <button
          className="hamburger"
          aria-label="Toggle sidebar"
          aria-expanded={sidebarOpen}
          onClick={() => setSidebarOpen((open) => !open)}
        >
          <span />
          <span />
          <span />
        </button>
        <span className="shell__brand">◍ Fishbowl</span>
      </header>

      <aside className={`sidebar${sidebarOpen ? " sidebar--open" : ""}`}>
        <div className="sidebar__brand">◍ Fishbowl</div>

        <nav className="sidebar__channels" aria-label="Channels">
          <h2 className="sidebar__heading">Channels</h2>
          <ChannelList onNavigate={() => setSidebarOpen(false)} />
          <NewChannelForm onCreated={() => setSidebarOpen(false)} />
        </nav>

        <footer className="sidebar__footer">
          <Avatar uid={user.uid} displayName={displayName} photoURL={profile?.photoURL} />
          <div className="sidebar__me">
            <span className="sidebar__name">{displayName}</span>
            {profile?.isGuest && <span className="sidebar__guest-tag">guest</span>}
          </div>
          <button className="btn btn--ghost" onClick={() => void signOut()}>
            Sign out
          </button>
        </footer>
      </aside>

      {sidebarOpen && (
        <div
          className="shell__scrim"
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <main className="shell__main" key={channelId ?? "home"}>
        <Outlet />
      </main>
    </div>
  );
}
