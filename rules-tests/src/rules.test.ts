import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, test } from "vitest";

let testEnv: RulesTestEnvironment;

const ALICE = "alice-uid";
const BOB = "bob-uid";
const GUEST = "guest-uid";
const CHANNEL = "general-channel";

const googleToken = {
  firebase: { sign_in_provider: "google.com" },
} as const;
const anonToken = { firebase: { sign_in_provider: "anonymous" } } as const;

function aliceDb() {
  return testEnv.authenticatedContext(ALICE, googleToken).firestore();
}

function bobDb() {
  return testEnv.authenticatedContext(BOB, googleToken).firestore();
}

function guestDb() {
  return testEnv.authenticatedContext(GUEST, anonToken).firestore();
}

function anonDb() {
  return testEnv.unauthenticatedContext().firestore();
}

function validMessage(authorId: string) {
  return {
    text: "hello world",
    authorId,
    authorName: "Alice",
    createdAt: serverTimestamp(),
  };
}

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "demo-fishbowl",
    firestore: {
      rules: readFileSync(
        resolve(import.meta.dirname, "../../firestore.rules"),
        "utf8",
      ),
    },
  });
});

afterAll(async () => {
  await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  // Seed server-owned data with rules disabled (mimics Admin SDK writes).
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, `channels/${CHANNEL}`), {
      name: "General",
      nameLower: "general",
      createdBy: ALICE,
      createdAt: new Date(),
    });
    await setDoc(doc(db, "channelSlugs/general"), { channelId: CHANNEL });
    await setDoc(doc(db, `channels/${CHANNEL}/messages/bob-msg`), {
      text: "bob's message",
      authorId: BOB,
      authorName: "Bob",
      createdAt: new Date(),
    });
    await setDoc(doc(db, `users/${BOB}`), {
      displayName: "Bob",
      photoURL: null,
      isGuest: false,
      createdAt: new Date(),
    });
  });
});

describe("unauthenticated access", () => {
  test("cannot read user docs", async () => {
    await assertFails(getDoc(doc(anonDb(), `users/${BOB}`)));
  });

  test("cannot write user docs", async () => {
    await assertFails(
      setDoc(doc(anonDb(), `users/${ALICE}`), {
        displayName: "Alice",
        photoURL: null,
        isGuest: false,
        createdAt: serverTimestamp(),
      }),
    );
  });

  test("cannot read channels", async () => {
    await assertFails(getDoc(doc(anonDb(), `channels/${CHANNEL}`)));
  });

  test("cannot read messages", async () => {
    await assertFails(
      getDoc(doc(anonDb(), `channels/${CHANNEL}/messages/bob-msg`)),
    );
  });

  test("cannot create messages", async () => {
    await assertFails(
      setDoc(
        doc(anonDb(), `channels/${CHANNEL}/messages/m1`),
        validMessage(ALICE),
      ),
    );
  });

  test("cannot write members or presence", async () => {
    await assertFails(
      setDoc(doc(anonDb(), `channels/${CHANNEL}/members/${ALICE}`), {
        displayName: "Alice",
        joinedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      setDoc(doc(anonDb(), `channels/${CHANNEL}/presence/${ALICE}`), {
        displayName: "Alice",
        lastSeen: serverTimestamp(),
      }),
    );
  });

  test("cannot read channelSlugs", async () => {
    await assertFails(getDoc(doc(anonDb(), "channelSlugs/general")));
  });
});

describe("users/{uid}", () => {
  test("signed-in user can read any user doc", async () => {
    await assertSucceeds(getDoc(doc(aliceDb(), `users/${BOB}`)));
  });

  test("guest can read user docs", async () => {
    await assertSucceeds(getDoc(doc(guestDb(), `users/${BOB}`)));
  });

  test("user can create own doc with correct isGuest", async () => {
    await assertSucceeds(
      setDoc(doc(aliceDb(), `users/${ALICE}`), {
        displayName: "Alice",
        photoURL: "https://example.com/a.png",
        isGuest: false,
        createdAt: serverTimestamp(),
      }),
    );
  });

  test("user can update own doc", async () => {
    await assertSucceeds(
      setDoc(doc(bobDb(), `users/${BOB}`), {
        displayName: "Bobby",
        photoURL: null,
        isGuest: false,
        createdAt: serverTimestamp(),
      }),
    );
  });

  test("user cannot write another uid's doc", async () => {
    await assertFails(
      setDoc(doc(aliceDb(), `users/${BOB}`), {
        displayName: "Impostor",
        photoURL: null,
        isGuest: false,
        createdAt: serverTimestamp(),
      }),
    );
  });

  test("anonymous user can create own doc with isGuest: true", async () => {
    await assertSucceeds(
      setDoc(doc(guestDb(), `users/${GUEST}`), {
        displayName: "Guesty",
        photoURL: null,
        isGuest: true,
        createdAt: serverTimestamp(),
      }),
    );
  });

  test("anonymous user denied when claiming isGuest: false", async () => {
    await assertFails(
      setDoc(doc(guestDb(), `users/${GUEST}`), {
        displayName: "Guesty",
        photoURL: null,
        isGuest: false,
        createdAt: serverTimestamp(),
      }),
    );
  });

  test("Google user denied when claiming isGuest: true", async () => {
    await assertFails(
      setDoc(doc(aliceDb(), `users/${ALICE}`), {
        displayName: "Alice",
        photoURL: null,
        isGuest: true,
        createdAt: serverTimestamp(),
      }),
    );
  });

  test("denied for empty displayName", async () => {
    await assertFails(
      setDoc(doc(aliceDb(), `users/${ALICE}`), {
        displayName: "",
        photoURL: null,
        isGuest: false,
        createdAt: serverTimestamp(),
      }),
    );
  });

  test("denied for displayName over 50 chars", async () => {
    await assertFails(
      setDoc(doc(aliceDb(), `users/${ALICE}`), {
        displayName: "x".repeat(51),
        photoURL: null,
        isGuest: false,
        createdAt: serverTimestamp(),
      }),
    );
  });

  test("denied for non-string displayName", async () => {
    await assertFails(
      setDoc(doc(aliceDb(), `users/${ALICE}`), {
        displayName: 42,
        photoURL: null,
        isGuest: false,
        createdAt: serverTimestamp(),
      }),
    );
  });

  test("cannot delete a user doc, even own", async () => {
    await assertFails(deleteDoc(doc(bobDb(), `users/${BOB}`)));
  });
});

describe("channels/{id}", () => {
  test("signed-in user can read a channel", async () => {
    await assertSucceeds(getDoc(doc(aliceDb(), `channels/${CHANNEL}`)));
  });

  test("guest can read a channel", async () => {
    await assertSucceeds(getDoc(doc(guestDb(), `channels/${CHANNEL}`)));
  });

  test("authed client cannot create a channel", async () => {
    await assertFails(
      setDoc(doc(aliceDb(), "channels/rogue"), {
        name: "Rogue",
        nameLower: "rogue",
        createdBy: ALICE,
        createdAt: serverTimestamp(),
      }),
    );
  });

  test("authed client cannot update a channel", async () => {
    await assertFails(
      updateDoc(doc(aliceDb(), `channels/${CHANNEL}`), { name: "Hijacked" }),
    );
  });

  test("authed client cannot delete a channel", async () => {
    await assertFails(deleteDoc(doc(aliceDb(), `channels/${CHANNEL}`)));
  });
});

describe("channelSlugs/{slug}", () => {
  test("authed client cannot read a slug doc", async () => {
    await assertFails(getDoc(doc(aliceDb(), "channelSlugs/general")));
  });

  test("authed client cannot write a slug doc", async () => {
    await assertFails(
      setDoc(doc(aliceDb(), "channelSlugs/rogue"), { channelId: "rogue" }),
    );
  });

  test("authed client cannot delete a slug doc", async () => {
    await assertFails(deleteDoc(doc(aliceDb(), "channelSlugs/general")));
  });
});

describe("channels/{id}/messages/{msgId}", () => {
  test("signed-in user can read messages", async () => {
    await assertSucceeds(
      getDoc(doc(aliceDb(), `channels/${CHANNEL}/messages/bob-msg`)),
    );
  });

  test("can create a valid message with own authorId", async () => {
    await assertSucceeds(
      setDoc(
        doc(aliceDb(), `channels/${CHANNEL}/messages/m1`),
        validMessage(ALICE),
      ),
    );
  });

  test("guest can create a valid message with own authorId", async () => {
    await assertSucceeds(
      setDoc(
        doc(guestDb(), `channels/${CHANNEL}/messages/m1`),
        validMessage(GUEST),
      ),
    );
  });

  test("denied with someone else's authorId (impersonation)", async () => {
    await assertFails(
      setDoc(
        doc(aliceDb(), `channels/${CHANNEL}/messages/m1`),
        validMessage(BOB),
      ),
    );
  });

  test("denied for empty text", async () => {
    await assertFails(
      setDoc(doc(aliceDb(), `channels/${CHANNEL}/messages/m1`), {
        ...validMessage(ALICE),
        text: "",
      }),
    );
  });

  test("denied for text over 2000 chars", async () => {
    await assertFails(
      setDoc(doc(aliceDb(), `channels/${CHANNEL}/messages/m1`), {
        ...validMessage(ALICE),
        text: "x".repeat(2001),
      }),
    );
  });

  test("allowed for text exactly 2000 chars", async () => {
    await assertSucceeds(
      setDoc(doc(aliceDb(), `channels/${CHANNEL}/messages/m1`), {
        ...validMessage(ALICE),
        text: "x".repeat(2000),
      }),
    );
  });

  test("denied for non-string text", async () => {
    await assertFails(
      setDoc(doc(aliceDb(), `channels/${CHANNEL}/messages/m1`), {
        ...validMessage(ALICE),
        text: 12345,
      }),
    );
  });

  test("denied when createdAt is not request.time", async () => {
    await assertFails(
      setDoc(doc(aliceDb(), `channels/${CHANNEL}/messages/m1`), {
        ...validMessage(ALICE),
        createdAt: new Date("2020-01-01"),
      }),
    );
  });

  test("denied for authorName over 50 chars", async () => {
    await assertFails(
      setDoc(doc(aliceDb(), `channels/${CHANNEL}/messages/m1`), {
        ...validMessage(ALICE),
        authorName: "x".repeat(51),
      }),
    );
  });

  test("denied with extra keys", async () => {
    await assertFails(
      setDoc(doc(aliceDb(), `channels/${CHANNEL}/messages/m1`), {
        ...validMessage(ALICE),
        extra: "nope",
      }),
    );
  });

  test("denied with missing keys", async () => {
    await assertFails(
      setDoc(doc(aliceDb(), `channels/${CHANNEL}/messages/m1`), {
        text: "hi",
        authorId: ALICE,
        createdAt: serverTimestamp(),
      }),
    );
  });

  test("can delete own message", async () => {
    await assertSucceeds(
      deleteDoc(doc(bobDb(), `channels/${CHANNEL}/messages/bob-msg`)),
    );
  });

  test("cannot delete another user's message", async () => {
    await assertFails(
      deleteDoc(doc(aliceDb(), `channels/${CHANNEL}/messages/bob-msg`)),
    );
  });

  test("cannot update a message, even own", async () => {
    await assertFails(
      updateDoc(doc(bobDb(), `channels/${CHANNEL}/messages/bob-msg`), {
        text: "edited",
      }),
    );
  });
});

describe("channels/{id}/members/{uid}", () => {
  test("signed-in user can read members", async () => {
    await assertSucceeds(
      getDoc(doc(aliceDb(), `channels/${CHANNEL}/members/${BOB}`)),
    );
  });

  test("can create own member entry", async () => {
    await assertSucceeds(
      setDoc(doc(aliceDb(), `channels/${CHANNEL}/members/${ALICE}`), {
        displayName: "Alice",
        joinedAt: serverTimestamp(),
      }),
    );
  });

  test("cannot create another user's member entry", async () => {
    await assertFails(
      setDoc(doc(aliceDb(), `channels/${CHANNEL}/members/${BOB}`), {
        displayName: "Bob",
        joinedAt: serverTimestamp(),
      }),
    );
  });

  test("can delete own member entry", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `channels/${CHANNEL}/members/${ALICE}`), {
        displayName: "Alice",
        joinedAt: new Date(),
      });
    });
    await assertSucceeds(
      deleteDoc(doc(aliceDb(), `channels/${CHANNEL}/members/${ALICE}`)),
    );
  });

  test("cannot delete another user's member entry", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `channels/${CHANNEL}/members/${BOB}`), {
        displayName: "Bob",
        joinedAt: new Date(),
      });
    });
    await assertFails(
      deleteDoc(doc(aliceDb(), `channels/${CHANNEL}/members/${BOB}`)),
    );
  });
});

describe("channels/{id}/presence/{uid}", () => {
  test("signed-in user can read presence", async () => {
    await assertSucceeds(
      getDoc(doc(aliceDb(), `channels/${CHANNEL}/presence/${BOB}`)),
    );
  });

  test("can write own presence with lastSeen == request.time", async () => {
    await assertSucceeds(
      setDoc(doc(aliceDb(), `channels/${CHANNEL}/presence/${ALICE}`), {
        displayName: "Alice",
        lastSeen: serverTimestamp(),
      }),
    );
  });

  test("cannot write another user's presence", async () => {
    await assertFails(
      setDoc(doc(aliceDb(), `channels/${CHANNEL}/presence/${BOB}`), {
        displayName: "Bob",
        lastSeen: serverTimestamp(),
      }),
    );
  });

  test("denied when lastSeen is not request.time", async () => {
    await assertFails(
      setDoc(doc(aliceDb(), `channels/${CHANNEL}/presence/${ALICE}`), {
        displayName: "Alice",
        lastSeen: new Date("2020-01-01"),
      }),
    );
  });

  test("can delete own presence entry", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `channels/${CHANNEL}/presence/${ALICE}`), {
        displayName: "Alice",
        lastSeen: new Date(),
      });
    });
    await assertSucceeds(
      deleteDoc(doc(aliceDb(), `channels/${CHANNEL}/presence/${ALICE}`)),
    );
  });

  test("cannot delete another user's presence entry", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `channels/${CHANNEL}/presence/${BOB}`), {
        displayName: "Bob",
        lastSeen: new Date(),
      });
    });
    await assertFails(
      deleteDoc(doc(aliceDb(), `channels/${CHANNEL}/presence/${BOB}`)),
    );
  });
});
