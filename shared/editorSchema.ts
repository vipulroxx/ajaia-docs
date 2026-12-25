import type { Extensions } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";

/**
 * The single definition of what a document may contain. The browser editor,
 * the file importer and the server-side validator all use this list, so
 * anything the server accepts is something the editor can render.
 */
export const editorExtensions: Extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: false, protocols: ["http", "https", "mailto"] },
  }),
];
