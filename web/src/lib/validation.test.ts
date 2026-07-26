import { expect, test } from "vitest";
import { validateGuestName } from "./validation";

test("accepts names between 1 and 50 chars", () => {
  expect(validateGuestName("A")).toBeNull();
  expect(validateGuestName("Ada Lovelace")).toBeNull();
  expect(validateGuestName("x".repeat(50))).toBeNull();
});

test("rejects empty or whitespace-only names", () => {
  expect(validateGuestName("")).not.toBeNull();
  expect(validateGuestName("   ")).not.toBeNull();
});

test("rejects names longer than 50 chars", () => {
  expect(validateGuestName("x".repeat(51))).not.toBeNull();
});

test("trims before measuring length", () => {
  expect(validateGuestName(`  ${"x".repeat(50)}  `)).toBeNull();
});
