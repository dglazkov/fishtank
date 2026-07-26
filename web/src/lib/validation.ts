export const GUEST_NAME_MAX = 50;

/** Returns an error message for an invalid guest display name, or null if valid. */
export function validateGuestName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) return "Please enter a name.";
  if (trimmed.length > GUEST_NAME_MAX) {
    return `Name must be ${GUEST_NAME_MAX} characters or fewer.`;
  }
  return null;
}
