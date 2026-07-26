import type { Member } from "../lib/channels";
import { Avatar } from "./Avatar";

interface MemberListProps {
  members: Member[];
  /** Uids considered online per the client freshness predicate. */
  online: Set<string>;
}

function MemberRow({ member, online }: { member: Member; online: boolean }) {
  return (
    <li className="members__item">
      <span className="members__avatar">
        <Avatar uid={member.uid} displayName={member.displayName} size={28} />
        {online && (
          <span
            className="members__dot"
            role="img"
            aria-label="online"
            title="Online"
          />
        )}
      </span>
      <span className="members__name">{member.displayName}</span>
    </li>
  );
}

/** Member panel body: online members (green dot) grouped above offline ones. */
export function MemberList({ members, online }: MemberListProps) {
  const onlineMembers = members.filter((m) => online.has(m.uid));
  const offlineMembers = members.filter((m) => !online.has(m.uid));

  return (
    <>
      {onlineMembers.length > 0 && (
        <>
          <h3 className="members__group">Online — {onlineMembers.length}</h3>
          <ul className="members__list">
            {onlineMembers.map((member) => (
              <MemberRow key={member.uid} member={member} online />
            ))}
          </ul>
        </>
      )}
      {offlineMembers.length > 0 && (
        <>
          <h3 className="members__group">Offline — {offlineMembers.length}</h3>
          <ul className="members__list">
            {offlineMembers.map((member) => (
              <MemberRow key={member.uid} member={member} online={false} />
            ))}
          </ul>
        </>
      )}
      {members.length === 0 && (
        <p className="members__empty">No members yet.</p>
      )}
    </>
  );
}
