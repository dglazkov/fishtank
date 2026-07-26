import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import type { Member } from "../lib/channels";
import { MemberList } from "./MemberList";

afterEach(cleanup);

const members: Member[] = [
  { uid: "alice", displayName: "Alice" },
  { uid: "bob", displayName: "Bob" },
  { uid: "carol", displayName: "Carol" },
];

test("partitions members into online and offline groups", () => {
  render(<MemberList members={members} online={new Set(["alice", "carol"])} />);

  const [onlineList, offlineList] = screen.getAllByRole("list");
  expect(screen.getByText("Online — 2")).toBeTruthy();
  expect(screen.getByText("Offline — 1")).toBeTruthy();

  const onlineNames = within(onlineList)
    .getAllByText(/Alice|Bob|Carol/)
    .map((el) => el.textContent);
  expect(onlineNames).toEqual(["Alice", "Carol"]);

  const offlineNames = within(offlineList)
    .getAllByText(/Alice|Bob|Carol/)
    .map((el) => el.textContent);
  expect(offlineNames).toEqual(["Bob"]);

  // Green dots only on online members.
  expect(screen.getAllByRole("img", { name: "online" })).toHaveLength(2);
  expect(within(offlineList).queryByRole("img", { name: "online" })).toBeNull();
});

test("everyone offline: no online group, no dots", () => {
  render(<MemberList members={members} online={new Set()} />);
  expect(screen.queryByText(/^Online/)).toBeNull();
  expect(screen.getByText("Offline — 3")).toBeTruthy();
  expect(screen.queryByRole("img", { name: "online" })).toBeNull();
});

test("everyone online: no offline group", () => {
  render(
    <MemberList members={members} online={new Set(["alice", "bob", "carol"])} />,
  );
  expect(screen.getByText("Online — 3")).toBeTruthy();
  expect(screen.queryByText(/^Offline/)).toBeNull();
  expect(screen.getAllByRole("img", { name: "online" })).toHaveLength(3);
});

test("empty member list shows placeholder", () => {
  render(<MemberList members={[]} online={new Set()} />);
  expect(screen.getByText("No members yet.")).toBeTruthy();
});
