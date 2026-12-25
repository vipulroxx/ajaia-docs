import type { JSONContent } from "@tiptap/core";

export type User = { id: string; name: string; email: string; color: string };

/** What the current user may do with a document. */
export type Access = "owner" | "editor" | "viewer";
export type ShareRole = Exclude<Access, "owner">;

export type DocumentSummary = {
  id: string;
  title: string;
  access: Access;
  owner: User;
  updatedAt: string;
  /** How many other people have access. */
  shareCount: number;
};

export type DocumentDetail = DocumentSummary & {
  content: JSONContent;
  /** Increments on every content save; used to detect conflicting edits. */
  version: number;
};

export type Share = { user: User; role: ShareRole };

export const MAX_TITLE_LENGTH = 200;
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
export const SUPPORTED_UPLOADS = [".txt", ".md", ".docx"] as const;
