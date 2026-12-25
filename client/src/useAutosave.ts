import type { JSONContent } from "@tiptap/core";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DocumentDetail } from "../../shared/types.ts";
import { api, ApiError, messageOf } from "./api.ts";

export type SaveState = { kind: "saved" | "saving" | "unsaved" } | { kind: "conflict" | "failed"; message: string };

const SAVE_DELAY_MS = 800;

/**
 * Saves shortly after typing stops, one request at a time, so a slow save can
 * never land after a newer one. A conflict stops saving until the user chooses.
 */
export function useAutosave(doc: DocumentDetail, readContent: () => JSONContent) {
  const [state, setState] = useState<SaveState>({ kind: "saved" });
  const version = useRef(doc.version);
  const dirty = useRef(false);
  const running = useRef<Promise<void> | null>(null);
  const blocked = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const read = useRef(readContent);
  read.current = readContent;

  const flush = useCallback((): Promise<void> => {
    clearTimeout(timer.current);
    if (running.current) return running.current;
    if (!dirty.current || blocked.current) return Promise.resolve();

    const run = async () => {
      while (dirty.current && !blocked.current) {
        dirty.current = false;
        setState({ kind: "saving" });
        try {
          version.current = (await api.save(doc.id, read.current(), version.current)).version;
          setState({ kind: dirty.current ? "unsaved" : "saved" });
        } catch (cause) {
          dirty.current = true;
          const conflict = cause instanceof ApiError && cause.code === "version_conflict";
          blocked.current = conflict;
          setState({ kind: conflict ? "conflict" : "failed", message: messageOf(cause) });
          return;
        }
      }
    };
    running.current = run().finally(() => {
      running.current = null;
    });
    return running.current;
  }, [doc.id]);

  const changed = useCallback(() => {
    dirty.current = true;
    if (blocked.current) return;
    setState({ kind: "unsaved" });
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY_MS);
  }, [flush]);

  useEffect(() => {
    // Leaving through the app saves first; closing the tab asks first.
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty.current || running.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      void flush();
    };
  }, [flush]);

  return { state, changed, retry: flush };
}
