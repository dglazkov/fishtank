import { useState, type FormEvent } from "react";
import { useAuth } from "../auth/context";
import { GUEST_NAME_MAX, validateGuestName } from "../lib/validation";

export function SignIn() {
  const { signInWithGoogle, signInAsGuest } = useAuth();
  const [guestName, setGuestName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleGoogle() {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
      setBusy(false);
    }
  }

  async function handleGuest(event: FormEvent) {
    event.preventDefault();
    const validationError = validateGuestName(guestName);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await signInAsGuest(guestName.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
      setBusy(false);
    }
  }

  return (
    <div className="welcome">
      <div className="welcome__card">
        <span className="welcome__logo" aria-hidden="true">
          ◍
        </span>
        <h1 className="welcome__title">Fishbowl</h1>
        <p className="welcome__tagline">Small rooms, real conversations.</p>

        <button className="btn btn--google" onClick={handleGoogle} disabled={busy}>
          Sign in with Google
        </button>

        <div className="welcome__divider">
          <span>or join as a guest</span>
        </div>

        <form className="welcome__guest" onSubmit={handleGuest}>
          <input
            className="input"
            type="text"
            placeholder="Your name"
            aria-label="Guest name"
            value={guestName}
            maxLength={GUEST_NAME_MAX + 10}
            onChange={(e) => setGuestName(e.target.value)}
            disabled={busy}
          />
          <button className="btn btn--guest" type="submit" disabled={busy}>
            Join as guest
          </button>
        </form>

        {error && (
          <p className="welcome__error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
