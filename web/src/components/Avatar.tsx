import { colorForUid, initialsForName } from "../lib/avatar";

interface AvatarProps {
  uid: string;
  displayName: string;
  photoURL?: string | null;
  size?: number;
}

export function Avatar({ uid, displayName, photoURL, size = 36 }: AvatarProps) {
  const style = { width: size, height: size, fontSize: size * 0.42 };

  if (photoURL) {
    return (
      <img
        className="avatar"
        src={photoURL}
        alt={displayName}
        style={style}
        referrerPolicy="no-referrer"
      />
    );
  }

  return (
    <span
      className="avatar avatar--initials"
      style={{ ...style, backgroundColor: colorForUid(uid) }}
      role="img"
      aria-label={displayName}
    >
      {initialsForName(displayName)}
    </span>
  );
}
