import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";

export interface Channel {
  id: string;
  name: string;
}

export interface Member {
  uid: string;
  displayName: string;
}

/** Live list of all channels, ordered by nameLower. */
export function subscribeToChannels(
  db: Firestore,
  onChange: (channels: Channel[]) => void,
): Unsubscribe {
  const q = query(collection(db, "channels"), orderBy("nameLower"));
  return onSnapshot(q, (snap) => {
    onChange(
      snap.docs.map((d) => ({
        id: d.id,
        name: (d.data().name as string) ?? d.id,
      })),
    );
  });
}

/** Live view of a single channel doc; `null` means it doesn't exist. */
export function subscribeToChannel(
  db: Firestore,
  channelId: string,
  onChange: (channel: Channel | null) => void,
): Unsubscribe {
  return onSnapshot(doc(db, "channels", channelId), (snap) => {
    if (!snap.exists()) {
      onChange(null);
      return;
    }
    onChange({ id: snap.id, name: (snap.data().name as string) ?? snap.id });
  });
}

/** Live list of a channel's members. */
export function subscribeToMembers(
  db: Firestore,
  channelId: string,
  onChange: (members: Member[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, "channels", channelId, "members"),
    orderBy("displayName"),
  );
  return onSnapshot(q, (snap) => {
    onChange(
      snap.docs.map((d) => ({
        uid: d.id,
        displayName: (d.data().displayName as string) ?? "Someone",
      })),
    );
  });
}

/**
 * Upserts channels/{id}/members/{uid} if absent. Rules only allow writing
 * your own uid's member doc. Skips the write when already a member so we
 * don't clobber the original joinedAt on every visit.
 */
export async function joinChannel(
  db: Firestore,
  channelId: string,
  uid: string,
  displayName: string,
): Promise<void> {
  const ref = doc(db, "channels", channelId, "members", uid);
  const snap = await getDoc(ref);
  if (snap.exists()) return;
  await setDoc(
    ref,
    { displayName, joinedAt: serverTimestamp() },
    { merge: true },
  );
}
