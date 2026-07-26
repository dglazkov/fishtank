#!/usr/bin/env node
// Seeds the local emulators with demo data: 3 users, 2 channels, and enough
// messages in #general (80) to exercise history paging (page size is 50).
//
// Run with the dev stack up:  npm run dev   (in one terminal)
//                             npm run seed  (in another)
//
// Safe to re-run: users/channels are keyed by fixed ids, and messages are
// only topped up to the target count.

// Point the Admin SDK at the emulators before importing it.
process.env.FIRESTORE_EMULATOR_HOST ??= "localhost:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= "localhost:9099";
process.env.GCLOUD_PROJECT ??= "demo-fishbowl";

const { initializeApp, getApps } = await import("firebase-admin/app");
const { getAuth } = await import("firebase-admin/auth");
const { getFirestore, Timestamp } = await import("firebase-admin/firestore");

const MESSAGE_TARGET = 80;

const USERS = [
  { uid: "seed-ada", displayName: "Ada" },
  { uid: "seed-grace", displayName: "Grace" },
  { uid: "seed-linus", displayName: "Linus" },
];

const CHANNELS = ["general", "random"];

const LINES = [
  "Anyone else watching the fish this morning?",
  "Just pushed the new build — looking good so far.",
  "The presence dots are surprisingly satisfying.",
  "Coffee first, code second. Always.",
  "Did someone say realtime? 🐟",
  "Scrolling back through history works great now.",
  "Emulators make this whole thing feel instant.",
  "Reminder: Enter sends, Shift+Enter for a newline.",
  "This channel is getting lively!",
  "Ok, back to work. Ping me if anything breaks.",
];

async function assertEmulatorsUp() {
  try {
    await fetch("http://127.0.0.1:8080/");
    await fetch("http://127.0.0.1:9099/");
  } catch {
    console.error(
      "✗ Emulators are not running on localhost:8080/9099.\n" +
        "  Start the dev stack first:  npm run dev",
    );
    process.exit(1);
  }
}

await assertEmulatorsUp();

const app = getApps()[0] ?? initializeApp({ projectId: process.env.GCLOUD_PROJECT });
const auth = getAuth(app);
const db = getFirestore(app);

// --- Users (Auth emulator + profile docs) ---------------------------------
for (const { uid, displayName } of USERS) {
  try {
    await auth.createUser({ uid, displayName });
    console.log(`+ auth user ${displayName} (${uid})`);
  } catch (err) {
    if (err?.code !== "auth/uid-already-exists") throw err;
    console.log(`= auth user ${displayName} (${uid}) already exists`);
  }
  await db.doc(`users/${uid}`).set({ displayName, isGuest: false }, { merge: true });
}

// --- Channels (same slug-uniqueness transaction as the API server) --------
const channelIds = {};
for (const name of CHANNELS) {
  const nameLower = name.toLowerCase();
  const slugRef = db.doc(`channelSlugs/${nameLower}`);
  const channelRef = db.collection("channels").doc();
  const id = await db.runTransaction(async (tx) => {
    const slug = await tx.get(slugRef);
    if (slug.exists) return slug.get("channelId");
    tx.create(slugRef, { channelId: channelRef.id });
    tx.create(channelRef, {
      name,
      nameLower,
      createdBy: USERS[0].uid,
      createdAt: Timestamp.now(),
    });
    return channelRef.id;
  });
  channelIds[name] = id;
  console.log(`${id === channelRef.id ? "+" : "="} channel #${name} (${id})`);
}

// --- Members of #general ---------------------------------------------------
const generalId = channelIds.general;
for (const { uid, displayName } of USERS) {
  await db
    .doc(`channels/${generalId}/members/${uid}`)
    .set({ displayName, joinedAt: Timestamp.now() }, { merge: true });
}
console.log(`= ${USERS.length} members in #general`);

// --- Messages in #general (top up to MESSAGE_TARGET) ----------------------
const messagesRef = db.collection(`channels/${generalId}/messages`);
const existing = (await messagesRef.count().get()).data().count;
const missing = Math.max(0, MESSAGE_TARGET - existing);

if (missing === 0) {
  console.log(`= #general already has ${existing} messages, nothing to add`);
} else {
  // Spread seeded history over the past few hours, oldest first.
  const now = Date.now();
  const stepMs = 90_000; // one message every 90s of "history"
  const batch = db.batch();
  for (let i = 0; i < missing; i++) {
    const author = USERS[i % USERS.length];
    const createdAt = Timestamp.fromMillis(now - (missing - i) * stepMs);
    batch.create(messagesRef.doc(), {
      text: `${LINES[i % LINES.length]} (#${existing + i + 1})`,
      authorId: author.uid,
      authorName: author.displayName,
      createdAt,
    });
  }
  await batch.commit();
  console.log(`+ ${missing} messages in #general (now ${existing + missing})`);
}

console.log("\n✓ Seed complete. Open http://localhost:5173 and join #general.");
