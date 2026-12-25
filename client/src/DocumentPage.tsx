import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { DocumentDetail, User } from "../../shared/types.ts";
import { api, messageOf } from "./api.ts";
import { DocumentEditor } from "./DocumentEditor.tsx";
import { ShareDialog } from "./ShareDialog.tsx";
import { TitleField } from "./TitleField.tsx";

export function DocumentPage({ user }: { user: User }) {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [sharing, setSharing] = useState(false);
  // Bumped to throw away the editor and load the latest saved version.
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let current = true;
    setDoc(null);
    setLoadError("");
    api.document(id).then(
      (loaded) => current && setDoc(loaded),
      (cause) => current && setLoadError(messageOf(cause)),
    );
    return () => {
      current = false;
    };
  }, [id, user.id, revision]);

  useEffect(() => {
    if (doc) document.title = `${doc.title} - Ajaia Docs`;
  }, [doc?.title]);

  if (loadError) return <p className="page-note" role="alert">{loadError} <Link to="/">Go to your documents</Link></p>;
  if (!doc) return <p className="page-note">Loading the document…</p>;

  const canEdit = doc.access !== "viewer";

  async function remove() {
    if (!doc || !window.confirm(`Delete "${doc.title}"? This can't be undone.`)) return;
    try {
      await api.remove(doc.id);
      navigate("/");
    } catch (cause) {
      setActionError(messageOf(cause));
    }
  }

  return (
    <main className="document">
      <div className="document-head">
        <TitleField
          title={doc.title}
          readOnly={!canEdit}
          onRename={async (title) => {
            const renamed = await api.rename(doc.id, title);
            setDoc((previous) => previous && { ...previous, title: renamed.title });
          }}
        />
        <p className="muted">{accessNote(doc)}</p>
        <div className="document-actions">
          <button type="button" onClick={() => setSharing(true)}>{doc.access === "owner" ? "Share" : "Who has access"}</button>
          {doc.access === "owner" && <button type="button" className="quiet" onClick={remove}>Delete</button>}
        </div>
      </div>
      {actionError && <p className="error" role="alert">{actionError}</p>}
      <DocumentEditor key={`${doc.id}:${revision}`} doc={doc} readOnly={!canEdit} onReload={() => setRevision((n) => n + 1)} />
      {sharing && (
        <ShareDialog
          doc={doc}
          user={user}
          onClose={() => setSharing(false)}
          onCountChange={(shareCount) => setDoc((previous) => previous && { ...previous, shareCount })}
          onLeave={() => navigate("/")}
        />
      )}
    </main>
  );
}

function accessNote(doc: DocumentDetail): string {
  if (doc.access === "viewer") return `View only. Owned by ${doc.owner.name}.`;
  if (doc.access === "editor") return `You can edit. Owned by ${doc.owner.name}.`;
  return doc.shareCount === 0 ? "Only you have access" : `Shared with ${doc.shareCount} ${doc.shareCount === 1 ? "person" : "people"}`;
}
