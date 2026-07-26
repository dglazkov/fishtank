import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

// Admin SDK setup. No credentials are needed locally: when
// FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST are set (by
// `firebase emulators:exec` or the dev script), the SDK automatically
// targets the emulators. In production on Cloud Run, Application Default
// Credentials are picked up from the service account.
const projectId = process.env.GCLOUD_PROJECT ?? "demo-fishbowl";

const app = getApps()[0] ?? initializeApp({ projectId });

export const auth = getAuth(app);
export const db = getFirestore(app);
