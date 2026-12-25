import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { MAX_UPLOAD_BYTES, SUPPORTED_UPLOADS, type DocumentDetail, type DocumentSummary, type User } from "../../shared/types.ts";
import { api, messageOf } from "./api.ts";
import { timeAgo } from "./time.ts";

export function HomePage({ user }: { user: User }) {
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    document.title = "Ajaia Docs";
    api.documents().then(setDocuments, (cause) => setError(messageOf(cause)));
  }, [user.id]);

  async function open(action: () => Promise<DocumentDetail>) {
    setBusy(true);
    setError("");
    try {
      const created = await action();
      navigate(`/d/${created.id}`);
    } catch (cause) {
      setError(messageOf(cause));
      setBusy(false);
    }
  }

  function importFile(file: File | undefined) {
    if (fileInput.current) fileInput.current.value = ""; // lets the same file be chosen again
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) return setError("That file is over the 2 MB limit.");
    void open(() => api.import(file));
  }

  const owned = documents?.filter((doc) => doc.access === "owner") ?? [];
  const shared = documents?.filter((doc) => doc.access !== "owner") ?? [];

  return (
    <main className="home">
      <div className="home-actions">
        <button type="button" className="primary" disabled={busy} onClick={() => open(() => api.create())}>New document</button>
        <button type="button" disabled={busy} onClick={() => fileInput.current?.click()}>Import a file</button>
        <input ref={fileInput} type="file" hidden accept={SUPPORTED_UPLOADS.join(",")} aria-label="File to import"
          onChange={(event) => importFile(event.target.files?.[0])} />
        <span className="muted">Imports .txt, .md and .docx, up to 2 MB</span>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {!documents && !error && <p className="muted">Loading your documents…</p>}
      {documents && (
        <>
          <DocumentList title="My documents" documents={owned} empty="Nothing here yet. Create a document or import a file." />
          <DocumentList title="Shared with me" documents={shared} empty="Documents that other people share with you appear here." />
        </>
      )}
    </main>
  );
}

function DocumentList({ title, documents, empty }: { title: string; documents: DocumentSummary[]; empty: string }) {
  return (
    <section className="document-list" aria-label={title}>
      <h2>{title}</h2>
      {documents.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ul>
          {documents.map((doc) => (
            <li key={doc.id}>
              <Link to={`/d/${doc.id}`}>{doc.title}</Link>
              <span className="muted">{describe(doc)}</span>
              <time className="muted" dateTime={doc.updatedAt}>{timeAgo(doc.updatedAt)}</time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function describe(doc: DocumentSummary): string {
  if (doc.access === "owner") {
    if (doc.shareCount === 0) return "Only you";
    return `Shared with ${doc.shareCount} ${doc.shareCount === 1 ? "person" : "people"}`;
  }
  return `${doc.owner.name} · ${doc.access === "editor" ? "You can edit" : "View only"}`;
}
