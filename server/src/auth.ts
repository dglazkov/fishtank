import type { NextFunction, Request, Response } from "express";
import { auth } from "./firebase.js";

export interface AuthedUser {
  uid: string;
  name?: string;
}

// Express request augmented by requireAuth.
export interface AuthedRequest extends Request {
  user?: AuthedUser;
}

/**
 * Parses `Authorization: Bearer <Firebase ID token>` and verifies it with
 * the Admin SDK (which honors FIREBASE_AUTH_EMULATOR_HOST locally).
 * Attaches `{uid, name}` to the request; responds 401 on any failure.
 */
export async function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ error: "missing bearer token" });
    return;
  }
  const token = header.slice("Bearer ".length).trim();
  try {
    const decoded = await auth.verifyIdToken(token);
    req.user = { uid: decoded.uid, name: decoded.name };
    next();
  } catch {
    res.status(401).json({ error: "invalid token" });
  }
}
