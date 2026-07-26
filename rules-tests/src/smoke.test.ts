import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { expect, test } from "vitest";

// Trivial smoke test: real rules tests land alongside the real Firestore rules
// in a later issue. This just proves the harness is installed and importable.
test("@firebase/rules-unit-testing is available", () => {
  expect(typeof initializeTestEnvironment).toBe("function");
});
