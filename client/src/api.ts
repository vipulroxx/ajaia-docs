import type { JSONContent } from "@tiptap/core";
import type { DocumentDetail, DocumentSummary, Share, ShareRole, User } from "../../shared/types.ts";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isForm = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined || isForm ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "offline", "Can't reach the server. Check your connection.");
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(response.status, data?.code ?? "internal", data?.message ?? "Something went wrong. Please try again.");
  }
  return data as T;
}

export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : "Something went wrong. Please try again.";

export const api = {
  users: () => request<User[]>("GET", "/users"),
  session: () => request<User>("GET", "/session"),
  signIn: (userId: string) => request<User>("POST", "/session", { userId }),
  signOut: () => request<void>("DELETE", "/session"),

  documents: () => request<DocumentSummary[]>("GET", "/documents"),
  document: (id: string) => request<DocumentDetail>("GET", `/documents/${id}`),
  create: (title?: string, content?: JSONContent) => request<DocumentDetail>("POST", "/documents", { title, content }),
  import: (file: File) => {
    const form = new FormData();
    form.set("file", file);
    return request<DocumentDetail>("POST", "/documents/import", form);
  },
  rename: (id: string, title: string) => request<DocumentDetail>("PUT", `/documents/${id}/title`, { title }),
  save: (id: string, content: JSONContent, baseVersion: number) =>
    request<DocumentDetail>("PUT", `/documents/${id}/content`, { content, baseVersion }),
  remove: (id: string) => request<void>("DELETE", `/documents/${id}`),

  shares: (id: string) => request<Share[]>("GET", `/documents/${id}/shares`),
  share: (id: string, email: string, role: ShareRole) => request<Share[]>("PUT", `/documents/${id}/shares`, { email, role }),
  unshare: (id: string, userId: string) => request<void>("DELETE", `/documents/${id}/shares/${userId}`),
};
