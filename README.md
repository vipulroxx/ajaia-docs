# Ajaia Docs

A small shared document editor. People can write formatted documents, import existing files, and share a document with someone else as a viewer or an editor.

Live app: https://ajaia-docs-woad-rho.vercel.app

There are no passwords. Pick one of three demo accounts (Ava, Ben or Priya) on the first screen. To see sharing from both sides, open a second account in a private window.

## What it does

- **Documents:** create, rename, edit and delete.
- **Formatting:** three heading levels, bold, italic, underline, strikethrough, lists, quotes, undo and redo. The usual keyboard shortcuts work.
- **Saving:** changes save shortly after you stop typing. The page shows whether your work is saved.
- **Import:** `.txt`, `.md` and `.docx` files up to 2 MB become editable documents.
- **Sharing:** the owner adds people by email as viewers or editors, changes their access or removes them. Anyone can leave a document shared with them.
- **Conflicts:** if two people edit the same version, the second save is refused. That person can keep their text as a copy or load the newer version.

## Run it

You need Node 22 or newer. No database setup is needed: without `DATABASE_URL`, the app keeps its data in an embedded Postgres in `.data`.

```sh
npm install
npm run dev        # http://localhost:5173
```

To run the production build locally:

```sh
npm run build
npm start          # http://localhost:3001
```

## Test it

```sh
npm run typecheck
npm test           # API: permissions, conflicts, sharing, file import
npm run test:e2e   # browser: needs Google Chrome installed
```

## Deploy it

On Vercel, import the project and connect a Postgres database so that `DATABASE_URL` is set. `vercel.json` runs `npm run build:vercel`, which produces the static site and one function for `/api`. The tables and demo accounts are created on the first request.

`SESSION_SECRET` is optional there. If it is missing, the signing key is derived from `DATABASE_URL`.

## Known limits

- Sign-in is a demo. Anyone with the link can open any of the three accounts, so don't put real information in it.
- Editing is not live. You see another person's changes after a reload, not as they type.
- Imports drop images, and the text of a table is kept but its rows and columns are lost.
- There is no version history, and deleting is permanent.

More detail: [architecture](docs/architecture.md) and [how AI was used](docs/ai-workflow.md).
