// Helpers for emulator-backed tests. Not part of the production build
// (excluded in tsconfig.build.json).

const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "localhost:9099";

/**
 * Creates a user via the Auth emulator's REST API and returns a real
 * Firebase ID token (verifiable by the Admin SDK when
 * FIREBASE_AUTH_EMULATOR_HOST is set). Any API key is accepted by the
 * emulator.
 */
export async function signUp(displayName: string): Promise<{ uid: string; idToken: string }> {
  const res = await fetch(
    `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: `${crypto.randomUUID()}@example.com`,
        password: "test-password",
        displayName,
        returnSecureToken: true,
      }),
    },
  );
  if (!res.ok) {
    throw new Error(`auth emulator signUp failed: ${res.status} ${await res.text()}`);
  }
  const body = (await res.json()) as { localId: string; idToken: string };
  return { uid: body.localId, idToken: body.idToken };
}
