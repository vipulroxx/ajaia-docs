import { useEffect, useRef, useState } from "react";
import { MAX_TITLE_LENGTH } from "../../shared/types.ts";
import { messageOf } from "./api.ts";

type Props = { title: string; readOnly: boolean; onRename: (title: string) => Promise<void> };

/** Saves on Enter or when focus leaves. Escape puts the old title back. */
export function TitleField({ title, readOnly, onRename }: Props) {
  const [value, setValue] = useState(title);
  const [error, setError] = useState("");
  const cancelled = useRef(false);

  useEffect(() => setValue(title), [title]);

  if (readOnly) return <h1 className="title">{title}</h1>;

  async function commit() {
    const next = value.trim();
    if (cancelled.current || !next || next === title) {
      cancelled.current = false;
      setValue(title);
      setError("");
      return;
    }
    try {
      await onRename(next);
      setError("");
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  return (
    <>
      <input
        className="title"
        aria-label="Document title"
        value={value}
        maxLength={MAX_TITLE_LENGTH}
        onChange={(event) => setValue(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Escape") cancelled.current = true;
          if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
        }}
      />
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
