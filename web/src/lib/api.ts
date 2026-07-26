/**
 * Client for the Cloud Run API. Always uses relative /api paths: the Vite dev
 * server proxies them to the local server, and in prod Firebase Hosting
 * rewrites /api/** to Cloud Run.
 */

export type CreateChannelResult =
  | { ok: true; id: string; name: string }
  | { ok: false; error: string };

export const NAME_TAKEN_ERROR = "That name is taken.";

/**
 * Creates a channel via POST /api/channels. Channel writes are server-only
 * (name uniqueness needs a transaction clients aren't allowed to run).
 */
export async function createChannel(
  name: string,
  getIdToken: () => Promise<string>,
): Promise<CreateChannelResult> {
  let res: Response;
  try {
    const token = await getIdToken();
    res = await fetch("/api/channels", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name }),
    });
  } catch {
    return { ok: false, error: "Network error — please try again." };
  }

  if (res.status === 201) {
    const data = (await res.json()) as { id: string; name: string };
    return { ok: true, id: data.id, name: data.name };
  }
  if (res.status === 409) {
    return { ok: false, error: NAME_TAKEN_ERROR };
  }
  if (res.status === 400) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    return { ok: false, error: data?.error ?? "That name isn't valid." };
  }
  return { ok: false, error: "Something went wrong — please try again." };
}
