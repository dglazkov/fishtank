import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { colorForUid } from "../lib/avatar";
import { Avatar } from "./Avatar";

afterEach(cleanup);

test("renders an img when photoURL is present", () => {
  render(
    <Avatar uid="u1" displayName="Ada Lovelace" photoURL="https://example.com/a.png" />,
  );
  const img = screen.getByRole("img", { name: "Ada Lovelace" });
  expect(img.tagName).toBe("IMG");
  expect(img.getAttribute("src")).toBe("https://example.com/a.png");
});

test("renders initials in a deterministic color without photoURL", () => {
  render(<Avatar uid="u1" displayName="Ada Lovelace" />);
  const badge = screen.getByRole("img", { name: "Ada Lovelace" });
  expect(badge.textContent).toBe("AL");
  expect(badge.tagName).toBe("SPAN");

  // Deterministic: same uid → same computed background color.
  const expected = colorForUid("u1");
  expect(badge.style.backgroundColor).toBe(hexToRgb(expected));
});

function hexToRgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}
