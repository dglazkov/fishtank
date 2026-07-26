/** Deterministic avatar helpers: initials from a display name and a color hashed from a uid. */

export const AVATAR_COLORS = [
  "#0f766e", // teal
  "#b45309", // amber
  "#be185d", // rose
  "#4338ca", // indigo
  "#15803d", // green
  "#a21caf", // fuchsia
  "#b91c1c", // red
  "#0369a1", // sky
] as const;

/** First letters of up to two words, uppercased. Falls back to "?" for empty names. */
export function initialsForName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  return words
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

/** Stable color chosen from AVATAR_COLORS by hashing the uid. */
export function colorForUid(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) | 0;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length]!;
}
