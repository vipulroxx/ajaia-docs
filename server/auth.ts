import type { RequestHandler, Response } from "express";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { User } from "../shared/types.ts";
import type { Db } from "./db.ts";
import { HttpError } from "./errors.ts";

const COOKIE = "session";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

declare global {
  namespace Express {
    interface Request {
      user: User;
    }
  }
}

/**
 * Demo sign-in: a signed cookie naming one of the seeded users. There are no
 * passwords by design, but the cookie cannot be forged, so every permission
 * check behind it is real.
 */
export function createAuth(db: Db, secret: string, secureCookie: boolean) {
  const sign = (payload: string) => createHmac("sha256", secret).update(payload).digest("base64url");

  function verify(token: string): string | null {
    const [userId, expires, signature] = token.split(".");
    if (!userId || !expires || !signature) return null;
    const expected = Buffer.from(sign(`${userId}.${expires}`));
    const actual = Buffer.from(signature);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
    return Number(expires) > Date.now() ? userId : null;
  }

  const cookieOptions = { httpOnly: true, sameSite: "lax", secure: secureCookie, path: "/" } as const;

  const requireUser: RequestHandler = async (req, _res, next) => {
    const token = req.headers.cookie
      ?.split(/;\s*/)
      .find((part) => part.startsWith(`${COOKIE}=`))
      ?.slice(COOKIE.length + 1);
    const userId = token && verify(token);
    const user = userId && (await db.query<User>("SELECT * FROM users WHERE id = $1", [userId])).rows[0];
    if (!user) throw new HttpError(401, "unauthenticated", "Please sign in.");
    req.user = user;
    next();
  };

  return {
    requireUser,
    signIn(res: Response, user: User) {
      const payload = `${user.id}.${Date.now() + MAX_AGE_MS}`;
      res.cookie(COOKIE, `${payload}.${sign(payload)}`, { ...cookieOptions, maxAge: MAX_AGE_MS });
    },
    signOut(res: Response) {
      res.clearCookie(COOKIE, cookieOptions);
    },
  };
}
