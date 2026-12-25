import type { IncomingMessage, ServerResponse } from "node:http";
import { createHash } from "node:crypto";
import { createApp } from "./app.ts";
import { openDb } from "./db.ts";

type Handler = (req: IncomingMessage, res: ServerResponse) => void;
let starting: Promise<Handler> | undefined;

async function start(): Promise<Handler> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL must be set when hosted.");
  // The database URL is already a secret, so sessions can be signed with a key
  // derived from it when no separate one is configured.
  const sessionSecret = process.env.SESSION_SECRET || createHash("sha256").update(`session:${url}`).digest("hex");
  return createApp({ db: await openDb({ url }), sessionSecret, secureCookie: true });
}

/** Vercel entry point. The app starts once per instance; a failed start is retried on the next request. */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    starting ??= start();
    (await starting)(req, res);
  } catch (error) {
    starting = undefined;
    console.error(error);
    res.writeHead(503, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ code: "unavailable", message: "The server couldn't start. Please try again in a moment." }));
  }
}
