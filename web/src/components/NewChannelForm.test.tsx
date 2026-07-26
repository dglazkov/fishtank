import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { User } from "firebase/auth";
import { MemoryRouter, useLocation } from "react-router-dom";
import { AuthContext, type AuthContextValue } from "../auth/context";
import { NewChannelForm } from "./NewChannelForm";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stubFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function LocationSpy() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname}</div>;
}

function renderForm() {
  const user = {
    uid: "u1",
    displayName: "Ada",
    getIdToken: vi.fn(async () => "test-token"),
  } as unknown as User;
  const value: AuthContextValue = {
    user,
    profile: null,
    loading: false,
    signInWithGoogle: vi.fn(async () => {}),
    signInAsGuest: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
  };
  return render(
    <AuthContext.Provider value={value}>
      <MemoryRouter>
        <NewChannelForm />
        <LocationSpy />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

function openAndSubmit(name: string) {
  fireEvent.click(screen.getByText("+ New channel"));
  fireEvent.change(screen.getByLabelText("Channel name"), {
    target: { value: name },
  });
  fireEvent.click(screen.getByText("Create"));
}

test("successful create navigates to the new channel and closes the form", async () => {
  const fetchMock = stubFetch(201, { id: "abc123", name: "general" });
  renderForm();
  openAndSubmit("general");

  await waitFor(() => {
    expect(screen.getByTestId("location").textContent).toBe("/c/abc123");
  });
  expect(screen.queryByLabelText("Channel name")).toBeNull();
  expect(fetchMock).toHaveBeenCalledOnce();
  const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("/api/channels");
  expect(init.body).toBe(JSON.stringify({ name: "general" }));
  expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test-token");
});

test("409 shows the taken error inline and stays put", async () => {
  stubFetch(409, { error: "name taken" });
  renderForm();
  openAndSubmit("general");

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toBe("That name is taken.");
  expect(screen.getByTestId("location").textContent).toBe("/");
});

test("400 shows the server validation error inline", async () => {
  stubFetch(400, { error: "name must be 3-40 characters" });
  renderForm();
  openAndSubmit("!!");

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toBe("name must be 3-40 characters");
  expect(screen.getByTestId("location").textContent).toBe("/");
});

test("empty name is rejected client-side without calling fetch", async () => {
  const fetchMock = stubFetch(201, {});
  renderForm();
  openAndSubmit("   ");

  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(fetchMock).not.toHaveBeenCalled();
});
