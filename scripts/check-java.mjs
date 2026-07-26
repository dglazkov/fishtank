#!/usr/bin/env node
// Preflight for `npm run dev`: the Firebase emulators require a Java runtime.
// Fail fast with an actionable message instead of letting the emulator spew a
// cryptic stack trace mid-startup.
import { spawnSync } from "node:child_process";

const result = spawnSync("java", ["-version"], { stdio: "ignore" });

if (result.error || result.status !== 0) {
  console.error(
    [
      "",
      "✗ Java was not found on your PATH.",
      "",
      "The Firebase emulators (Firestore + Auth) require a Java runtime (JDK 11+).",
      "Install one and try again, e.g.:",
      "",
      "  macOS:          brew install openjdk@17",
      "  Debian/Ubuntu:  sudo apt-get install openjdk-17-jre-headless",
      "  Windows/other:  https://adoptium.net/",
      "",
    ].join("\n"),
  );
  process.exit(1);
}
