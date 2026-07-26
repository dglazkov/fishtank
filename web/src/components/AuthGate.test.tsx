import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { User } from "firebase/auth";
import { AuthContext, type AuthContextValue } from "../auth/context";
import { AuthGate } from "./AuthGate";

afterEach(cleanup);

function makeAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: null,
    profile: null,
    loading: false,
    signInWithGoogle: vi.fn(async () => {}),
    signInAsGuest: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
    ...overrides,
  };
}

function renderGate(value: AuthContextValue) {
  return render(
    <AuthContext.Provider value={value}>
      <AuthGate>
        <div>secret app content</div>
      </AuthGate>
    </AuthContext.Provider>,
  );
}

test("shows loading state while auth resolves", () => {
  renderGate(makeAuthValue({ loading: true }));
  expect(screen.getByRole("status")).toBeTruthy();
  expect(screen.queryByText("secret app content")).toBeNull();
});

test("unauthenticated users see the sign-in screen, not the app", () => {
  renderGate(makeAuthValue());
  expect(screen.getByText("Sign in with Google")).toBeTruthy();
  expect(screen.getByText("Join as guest")).toBeTruthy();
  expect(screen.queryByText("secret app content")).toBeNull();
});

test("authenticated users see the app, not the sign-in screen", () => {
  const user = { uid: "u1", displayName: "Ada", isAnonymous: false } as User;
  renderGate(makeAuthValue({ user }));
  expect(screen.getByText("secret app content")).toBeTruthy();
  expect(screen.queryByText("Sign in with Google")).toBeNull();
});

test("guest join rejects an empty name without calling signInAsGuest", () => {
  const value = makeAuthValue();
  renderGate(value);
  fireEvent.click(screen.getByText("Join as guest"));
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(value.signInAsGuest).not.toHaveBeenCalled();
});

test("guest join rejects a too-long name", () => {
  const value = makeAuthValue();
  renderGate(value);
  fireEvent.change(screen.getByLabelText("Guest name"), {
    target: { value: "x".repeat(51) },
  });
  fireEvent.click(screen.getByText("Join as guest"));
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(value.signInAsGuest).not.toHaveBeenCalled();
});

test("guest join submits a trimmed valid name", () => {
  const value = makeAuthValue();
  renderGate(value);
  fireEvent.change(screen.getByLabelText("Guest name"), {
    target: { value: "  Fish Fan  " },
  });
  fireEvent.click(screen.getByText("Join as guest"));
  expect(value.signInAsGuest).toHaveBeenCalledWith("Fish Fan");
  expect(screen.queryByRole("alert")).toBeNull();
});
