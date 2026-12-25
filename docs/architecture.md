# Architecture

One TypeScript project with three parts:

| Folder | What it holds |
| --- | --- |
| `client/` | React app built with Vite. The editor is Tiptap. |
| `server/` | Express API, access rules, file import and SQL. |
| `shared/` | Types and the editor's document schema, used by both sides. |

Data lives in Postgres in three tables: `users`, `documents` and `document_shares`. Locally the same SQL runs on PGlite, an embedded Postgres.

## Decisions

**Documents are stored as Tiptap JSON, not HTML.** The browser and the server share one schema definition (`shared/editorSchema.ts`). The server checks every save against it, so nothing can be stored that the editor can't display, and there is no stored HTML to sanitise later.

**Conflicts are detected, not merged.** Each document has a version number, and a save must name the version it started from. The update runs only if that version is still current, in a single SQL statement, so two simultaneous saves can't both win. Live merging with something like Yjs would be nicer to use, but it needs a persistent connection and much more code. Refusing a stale save is the smallest design that never loses work without telling someone.

**Access is decided on the server.** The browser hides buttons a person can't use, but every request is checked again. A document you have no access to answers "not found" rather than "forbidden", so its existence isn't revealed.

**Imported files are treated as untrusted.** Word and Markdown files are converted to HTML, stripped to a short list of allowed tags, and then parsed into the editor's schema.

**Demo sign-in uses a signed cookie.** There are no passwords, but the cookie can't be forged, so the permission checks behind it are real.

## What I would do next

1. Real accounts, and invitations for people who don't have one yet.
2. Version history, which would also make delete recoverable.
3. Live editing with presence.
4. Search across titles and content.
