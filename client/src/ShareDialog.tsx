import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DocumentDetail, Share, ShareRole, User } from "../../shared/types.ts";
import { api, messageOf } from "./api.ts";
import { Avatar } from "./Avatar.tsx";

type Props = {
  doc: DocumentDetail;
  user: User;
  onClose: () => void;
  onCountChange: (count: number) => void;
  onLeave: () => void;
};

export function ShareDialog({ doc, user, onClose, onCountChange, onLeave }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [shares, setShares] = useState<Share[] | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ShareRole>("editor");
  const [error, setError] = useState("");
  const isOwner = doc.access === "owner";

  useEffect(() => {
    dialog.current?.showModal();
    api.shares(doc.id).then(setShares, (cause) => setError(messageOf(cause)));
    api.users().then(setUsers, () => undefined); // only used for suggestions
  }, [doc.id]);

  function apply(next: Share[]) {
    setShares(next);
    onCountChange(next.length);
  }

  async function attempt(action: () => Promise<void>) {
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  const add = (event: FormEvent) => {
    event.preventDefault();
    void attempt(async () => {
      apply(await api.share(doc.id, email.trim(), role));
      setEmail("");
    });
  };

  const remove = (target: User) =>
    attempt(async () => {
      await api.unshare(doc.id, target.id);
      if (target.id === user.id) return onLeave();
      apply((shares ?? []).filter((share) => share.user.id !== target.id));
    });

  const suggestions = users.filter((candidate) => candidate.id !== doc.owner.id && !shares?.some((share) => share.user.id === candidate.id));

  return (
    <dialog ref={dialog} className="share" aria-labelledby="share-title" onClose={onClose}>
      <h2 id="share-title">{isOwner ? "Share this document" : "Who has access"}</h2>
      {isOwner && (
        <form onSubmit={add}>
          <label>
            Email
            <input type="email" required value={email} list="people" autoComplete="off" onChange={(event) => setEmail(event.target.value)} />
          </label>
          <datalist id="people">
            {suggestions.map((candidate) => <option key={candidate.id} value={candidate.email}>{candidate.name}</option>)}
          </datalist>
          <label>
            Access
            <select value={role} onChange={(event) => setRole(event.target.value as ShareRole)}>
              <option value="editor">Can edit</option>
              <option value="viewer">Can view</option>
            </select>
          </label>
          <button type="submit" className="primary">Share</button>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="people">
        <li>
          <Avatar user={doc.owner} />
          <span className="person"><strong>{doc.owner.name}</strong><span className="muted">{doc.owner.email}</span></span>
          <span className="muted">Owner</span>
        </li>
        {shares?.map(({ user: person, role: current }) => (
          <li key={person.id}>
            <Avatar user={person} />
            <span className="person"><strong>{person.name}</strong><span className="muted">{person.email}</span></span>
            {isOwner ? (
              <select
                aria-label={`Access for ${person.name}`}
                value={current}
                onChange={(event) => attempt(async () => apply(await api.share(doc.id, person.email, event.target.value as ShareRole)))}
              >
                <option value="editor">Can edit</option>
                <option value="viewer">Can view</option>
              </select>
            ) : (
              <span className="muted">{current === "editor" ? "Can edit" : "Can view"}</span>
            )}
            {(isOwner || person.id === user.id) && (
              <button type="button" className="quiet" onClick={() => remove(person)}>
                {person.id === user.id ? "Leave" : "Remove"}
                <span className="visually-hidden"> {person.name}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="dialog-foot">
        <button type="button" onClick={() => dialog.current?.close()}>Done</button>
      </div>
    </dialog>
  );
}
