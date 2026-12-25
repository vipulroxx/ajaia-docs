import type { JSONContent } from "@tiptap/core";
import Placeholder from "@tiptap/extension-placeholder";
import { EditorContent, useEditor } from "@tiptap/react";
import { useRef, useState } from "react";
import { useNavigate } from "react-router";
import { editorExtensions } from "../../shared/editorSchema.ts";
import { MAX_TITLE_LENGTH, type DocumentDetail } from "../../shared/types.ts";
import { api, messageOf } from "./api.ts";
import { Toolbar } from "./Toolbar.tsx";
import { useAutosave, type SaveState } from "./useAutosave.ts";

type Props = { doc: DocumentDetail; readOnly: boolean; onReload: () => void };

export function DocumentEditor({ doc, readOnly, onReload }: Props) {
  const latest = useRef<JSONContent>(doc.content);
  const { state, changed, retry } = useAutosave(doc, () => latest.current);

  const editor = useEditor({
    extensions: [...editorExtensions, Placeholder.configure({ placeholder: "Start writing…" })],
    content: doc.content,
    editable: !readOnly,
    editorProps: { attributes: { "aria-label": "Document content", role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor }) => {
      latest.current = editor.getJSON();
      changed();
    },
  });

  return (
    <>
      {!readOnly && editor && (
        <div className="editor-bar">
          <Toolbar editor={editor} />
          <SaveStatus state={state} onRetry={retry} />
        </div>
      )}
      {state.kind === "conflict" && <ConflictNotice doc={doc} content={() => latest.current} onReload={onReload} />}
      <EditorContent editor={editor} className="paper" />
    </>
  );
}

function SaveStatus({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  const label = { saved: "Saved", saving: "Saving…", unsaved: "Editing…", conflict: "Not saved", failed: "Not saved" }[state.kind];
  return (
    <span className="save-status" role="status" data-state={state.kind}>
      {label}
      {state.kind === "failed" && (
        <>
          <span className="save-detail">{state.message}</span>
          <button type="button" className="quiet" onClick={onRetry}>Try again</button>
        </>
      )}
    </span>
  );
}

/** Two people saved over each other. Neither version is dropped without asking. */
function ConflictNotice({ doc, content, onReload }: { doc: DocumentDetail; content: () => JSONContent; onReload: () => void }) {
  const navigate = useNavigate();
  const [error, setError] = useState("");

  async function keepCopy() {
    const suffix = " (my copy)";
    try {
      const copy = await api.create(doc.title.slice(0, MAX_TITLE_LENGTH - suffix.length) + suffix, content());
      navigate(`/d/${copy.id}`);
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  return (
    <div className="conflict" role="alert">
      <p>Someone else saved this document while you were editing, so your latest changes aren't saved here.</p>
      <div>
        <button type="button" className="primary" onClick={keepCopy}>Save mine as a copy</button>
        <button type="button" onClick={onReload}>Discard mine and load theirs</button>
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
