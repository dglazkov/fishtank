import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { Message } from "../lib/messages";
import { MessageList } from "./MessageList";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function msg(
  id: string,
  authorId: string,
  authorName: string,
  createdAtMs: number,
  text = `text-${id}`,
): Message {
  return { id, text, authorId, authorName, createdAt: new Date(createdAtMs), pending: false };
}

const noop = () => {};

function renderList(
  messages: Message[],
  overrides: Partial<Parameters<typeof MessageList>[0]> = {},
) {
  return render(
    <MessageList
      messages={messages}
      currentUid="me"
      hasOlder={false}
      loadingOlder={false}
      onLoadOlder={noop}
      onDelete={noop}
      {...overrides}
    />,
  );
}

test("shows the empty state for a fresh channel", () => {
  renderList([]);
  expect(screen.getByText(/No messages yet/)).toBeTruthy();
});

test("groups consecutive messages by the same author", () => {
  const base = Date.UTC(2026, 0, 15);
  renderList([
    msg("1", "alice", "Alice", base),
    msg("2", "alice", "Alice", base + 1000),
    msg("3", "bob", "Bob", base + 2000),
    msg("4", "alice", "Alice", base + 3000),
  ]);

  // Alice's first two messages share one group header; her later message
  // (after Bob's) starts a new group.
  expect(screen.getAllByText("Alice")).toHaveLength(2);
  expect(screen.getAllByText("Bob")).toHaveLength(1);
  expect(screen.getByText("text-1")).toBeTruthy();
  expect(screen.getByText("text-2")).toBeTruthy();
});

test("delete affordance appears only on own messages", () => {
  const base = Date.UTC(2026, 0, 15);
  renderList([
    msg("mine", "me", "Me", base),
    msg("theirs", "other", "Other", base + 1000),
  ]);

  expect(screen.getAllByLabelText("Delete message")).toHaveLength(1);
});

test("confirming delete calls onDelete with the message id", () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  const onDelete = vi.fn();
  renderList([msg("mine", "me", "Me", Date.UTC(2026, 0, 15))], { onDelete });

  fireEvent.click(screen.getByLabelText("Delete message"));

  expect(window.confirm).toHaveBeenCalled();
  expect(onDelete).toHaveBeenCalledTimes(1);
  expect(onDelete).toHaveBeenCalledWith("mine");
});

test("cancelling the confirm does not delete", () => {
  vi.spyOn(window, "confirm").mockReturnValue(false);
  const onDelete = vi.fn();
  renderList([msg("mine", "me", "Me", Date.UTC(2026, 0, 15))], { onDelete });

  fireEvent.click(screen.getByLabelText("Delete message"));

  expect(onDelete).not.toHaveBeenCalled();
});

test("load older button appears when older pages exist", () => {
  const onLoadOlder = vi.fn();
  renderList([msg("1", "me", "Me", Date.UTC(2026, 0, 15))], {
    hasOlder: true,
    onLoadOlder,
  });

  fireEvent.click(screen.getByText("Load older messages"));
  expect(onLoadOlder).toHaveBeenCalledOnce();
});

test("load older button is absent when there is no more history", () => {
  renderList([msg("1", "me", "Me", Date.UTC(2026, 0, 15))]);
  expect(screen.queryByText("Load older messages")).toBeNull();
});
