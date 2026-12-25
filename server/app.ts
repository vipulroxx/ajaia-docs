import express, { type ErrorRequestHandler } from "express";
import multer from "multer";
import path from "node:path";
import { z } from "zod";
import { MAX_TITLE_LENGTH, MAX_UPLOAD_BYTES, type User } from "../shared/types.ts";
import { createAuth } from "./auth.ts";
import { EMPTY_CONTENT, importFile, parseContent } from "./content.ts";
import type { Db } from "./db.ts";
import { createDocumentStore } from "./documents.ts";
import { HttpError } from "./errors.ts";

const title = z.string().trim().min(1, "Give the document a title.").max(MAX_TITLE_LENGTH, "That title is too long.");
const createBody = z.object({ title: title.default("Untitled document"), content: z.unknown().optional() });
const renameBody = z.object({ title });
const contentBody = z.object({ content: z.unknown(), baseVersion: z.number().int().positive() });
const shareBody = z.object({ email: z.email("Enter a valid email address."), role: z.enum(["viewer", "editor"]) });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  defParamCharset: "utf8",
});

type Options = { db: Db; sessionSecret: string; secureCookie?: boolean; clientDir?: string };

export function createApp({ db, sessionSecret, secureCookie = false, clientDir }: Options) {
  const app = express();
  const auth = createAuth(db, sessionSecret, secureCookie);
  const documents = createDocumentStore(db);

  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.set({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin" });
    next();
  });
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", async (_req, res) => {
    await db.query("SELECT 1");
    res.json({ ok: true });
  });

  // Public: the sign-in page lists the demo accounts.
  app.get("/api/users", async (_req, res) => {
    res.json((await db.query<User>("SELECT * FROM users ORDER BY name")).rows);
  });

  app.post("/api/session", async (req, res) => {
    const { userId } = z.object({ userId: z.string() }).parse(req.body);
    const user = (await db.query<User>("SELECT * FROM users WHERE id = $1", [userId])).rows[0];
    if (!user) throw new HttpError(400, "unknown_user", "That demo account doesn't exist.");
    auth.signIn(res, user);
    res.json(user);
  });

  app.delete("/api/session", (_req, res) => {
    auth.signOut(res);
    res.status(204).end();
  });

  const api = express.Router();
  api.use(auth.requireUser);

  api.param("id", (_req, _res, next, id) => {
    if (z.guid().safeParse(id).success) return next();
    next(new HttpError(404, "not_found", "This document doesn't exist, or you don't have access to it."));
  });

  api.get("/session", (req, res) => void res.json(req.user));

  api.get("/documents", async (req, res) => {
    res.json(await documents.list(req.user.id));
  });

  api.post("/documents", async (req, res) => {
    const body = createBody.parse(req.body ?? {});
    const content = body.content === undefined ? EMPTY_CONTENT : parseContent(body.content);
    res.status(201).json(await documents.create(req.user.id, body.title, content));
  });

  api.post("/documents/import", upload.single("file"), async (req, res) => {
    if (!req.file) throw new HttpError(400, "missing_file", "Choose a file to import.");
    const imported = await importFile(req.file.originalname, req.file.buffer);
    res.status(201).json(await documents.create(req.user.id, imported.title, imported.content));
  });

  api.get("/documents/:id", async (req, res) => {
    res.json(await documents.get(req.user.id, req.params.id));
  });

  api.put("/documents/:id/title", async (req, res) => {
    const body = renameBody.parse(req.body);
    res.json(await documents.rename(req.user.id, req.params.id, body.title));
  });

  api.put("/documents/:id/content", async (req, res) => {
    const body = contentBody.parse(req.body);
    res.json(await documents.saveContent(req.user.id, req.params.id, parseContent(body.content), body.baseVersion));
  });

  api.delete("/documents/:id", async (req, res) => {
    await documents.remove(req.user.id, req.params.id);
    res.status(204).end();
  });

  api.get("/documents/:id/shares", async (req, res) => {
    res.json(await documents.listShares(req.user.id, req.params.id));
  });

  api.put("/documents/:id/shares", async (req, res) => {
    const body = shareBody.parse(req.body);
    await documents.share(req.user.id, req.params.id, body.email, body.role);
    res.json(await documents.listShares(req.user.id, req.params.id));
  });

  api.delete("/documents/:id/shares/:userId", async (req, res) => {
    await documents.unshare(req.user.id, req.params.id, req.params.userId);
    res.status(204).end();
  });

  api.use(() => {
    throw new HttpError(404, "not_found", "Unknown API route.");
  });
  app.use("/api", api);

  if (clientDir) {
    app.use("/assets", express.static(path.join(clientDir, "assets"), { immutable: true, maxAge: "1y" }));
    app.use(express.static(clientDir));
    app.get("/{*path}", (_req, res) => res.sendFile(path.join(clientDir, "index.html")));
  }

  app.use(handleError);
  return app;
}

const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const { status, code, message } = describeError(error);
  if (status === 500) console.error(error);
  res.status(status).json({ code, message });
};

function describeError(error: unknown): { status: number; code: string; message: string } {
  if (error instanceof HttpError) return error;
  if (error instanceof z.ZodError) {
    return { status: 400, code: "invalid_request", message: error.issues[0]?.message ?? "Invalid request." };
  }
  if (error instanceof multer.MulterError) {
    return error.code === "LIMIT_FILE_SIZE"
      ? { status: 413, code: "file_too_large", message: "That file is over the 2 MB limit." }
      : { status: 400, code: "invalid_upload", message: "Upload one file at a time." };
  }
  // body-parser marks its own failures with a type and a 4xx status.
  const { type } = (error ?? {}) as { type?: string };
  if (type === "entity.too.large") {
    return { status: 413, code: "document_too_large", message: "This document is too large to save (2 MB limit)." };
  }
  if (type === "entity.parse.failed") return { status: 400, code: "invalid_json", message: "The request wasn't valid JSON." };
  return { status: 500, code: "internal", message: "Something went wrong on our side. Please try again." };
}
