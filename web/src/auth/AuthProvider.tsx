import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import { AuthContext, type Profile } from "./context";

/** Upsert users/{uid} to match the shape required by security rules. */
async function upsertUserDoc(user: User, displayName: string) {
  await setDoc(
    doc(db, "users", user.uid),
    {
      displayName,
      photoURL: user.photoURL ?? null,
      isGuest: user.isAnonymous,
      createdAt: serverTimestamp(),
    },
    { merge: true },
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return onAuthStateChanged(auth, (next) => {
      setUser(next);
      if (!next) {
        setProfile(null);
        setLoading(false);
      }
    });
  }, []);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    const unsubscribe = onSnapshot(doc(db, "users", user.uid), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setProfile({
          displayName: (data.displayName as string) ?? "",
          photoURL: (data.photoURL as string | null) ?? null,
          isGuest: Boolean(data.isGuest),
        });
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, [user]);

  const signInWithGoogle = useCallback(async () => {
    const cred = await signInWithPopup(auth, new GoogleAuthProvider());
    await upsertUserDoc(cred.user, cred.user.displayName ?? "Someone");
  }, []);

  const signInAsGuest = useCallback(async (displayName: string) => {
    const cred = await signInAnonymously(auth);
    await updateProfile(cred.user, { displayName });
    await upsertUserDoc(cred.user, displayName);
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, profile, loading, signInWithGoogle, signInAsGuest, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}
