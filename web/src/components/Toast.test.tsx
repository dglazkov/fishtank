import { cleanup, fireEvent, render, screen, act } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ToastProvider, TOAST_TTL_MS, useToast } from "./Toast";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

beforeEach(() => {
  vi.useFakeTimers();
});

function Trigger({ message }: { message: string }) {
  const { showError } = useToast();
  return <button onClick={() => showError(message)}>boom</button>;
}

test("showError renders a dismissible error toast", () => {
  render(
    <ToastProvider>
      <Trigger message="Your message didn't send." />
    </ToastProvider>,
  );

  expect(screen.queryByRole("alert")).toBeNull();

  fireEvent.click(screen.getByText("boom"));
  expect(screen.getByRole("alert").textContent).toContain(
    "Your message didn't send.",
  );

  fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
  expect(screen.queryByRole("alert")).toBeNull();
});

test("toasts auto-dismiss after the TTL", () => {
  render(
    <ToastProvider>
      <Trigger message="oops" />
    </ToastProvider>,
  );

  fireEvent.click(screen.getByText("boom"));
  expect(screen.getByRole("alert")).toBeTruthy();

  act(() => {
    vi.advanceTimersByTime(TOAST_TTL_MS + 1);
  });
  expect(screen.queryByRole("alert")).toBeNull();
});

test("multiple toasts stack and dismiss independently", () => {
  render(
    <ToastProvider>
      <Trigger message="first" />
    </ToastProvider>,
  );

  fireEvent.click(screen.getByText("boom"));
  fireEvent.click(screen.getByText("boom"));
  expect(screen.getAllByRole("button", { name: "Dismiss" })).toHaveLength(2);

  fireEvent.click(screen.getAllByRole("button", { name: "Dismiss" })[0]);
  expect(screen.getAllByRole("button", { name: "Dismiss" })).toHaveLength(1);
});

test("useToast outside a provider throws", () => {
  // Silence React's error boundary noise for the expected throw.
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(() => render(<Trigger message="x" />)).toThrow(
    /useToast must be used within a ToastProvider/,
  );
  spy.mockRestore();
});
