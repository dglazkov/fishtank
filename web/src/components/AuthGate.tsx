import type { ReactNode } from "react";
import { useAuth } from "../auth/context";
import { SignIn } from "./SignIn";

/** Shows a loading state, then the sign-in screen or the authenticated app. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="welcome">
        <p className="loading" role="status">
          Loading…
        </p>
      </div>
    );
  }

  if (!user) return <SignIn />;

  return <>{children}</>;
}
