import { expect, test } from "vitest";
import { AVATAR_COLORS, colorForUid, initialsForName } from "./avatar";

test("initialsForName takes first letters of up to two words", () => {
  expect(initialsForName("Ada Lovelace")).toBe("AL");
  expect(initialsForName("ada lovelace king")).toBe("AL");
  expect(initialsForName("Solo")).toBe("S");
});

test("initialsForName handles whitespace and empty input", () => {
  expect(initialsForName("  spaced   out  ")).toBe("SO");
  expect(initialsForName("")).toBe("?");
  expect(initialsForName("   ")).toBe("?");
});

test("colorForUid is deterministic", () => {
  expect(colorForUid("uid-abc-123")).toBe(colorForUid("uid-abc-123"));
});

test("colorForUid always returns a palette color", () => {
  const uids = ["a", "zz", "uid-1", "uid-2", "🐟", "some-long-firebase-uid-x9"];
  for (const uid of uids) {
    expect(AVATAR_COLORS).toContain(colorForUid(uid));
  }
});

test("colorForUid varies across uids", () => {
  const colors = new Set(
    Array.from({ length: 40 }, (_, i) => colorForUid(`uid-${i}`)),
  );
  expect(colors.size).toBeGreaterThan(1);
});
