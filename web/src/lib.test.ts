import { expect, test } from "vitest";
import { formatCount } from "./lib";

test("formatCount renders the count", () => {
  expect(formatCount(0)).toBe("count is 0");
  expect(formatCount(42)).toBe("count is 42");
});
