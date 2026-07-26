#!/usr/bin/env node
// Blocks until the Firestore emulator answers on localhost:8080, so the API
// server never accepts traffic before its backing store exists. Used by the
// root `npm run dev` orchestration.
const URL = "http://127.0.0.1:8080/";
const TIMEOUT_MS = 60_000;
const POLL_MS = 500;

const deadline = Date.now() + TIMEOUT_MS;

for (;;) {
  try {
    await fetch(URL);
    process.exit(0);
  } catch {
    if (Date.now() > deadline) {
      console.error(
        "✗ Timed out waiting for the Firestore emulator on localhost:8080. " +
          "Is `firebase emulators:start` failing? Check the [emulators] output above.",
      );
      process.exit(1);
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}
