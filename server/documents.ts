import type { JSONContent } from "@tiptap/core";
import type { Access, DocumentDetail, DocumentSummary, Share, ShareRole, User } from "../shared/types.ts";
import type { Db } from "./db.ts";
import { HttpError } from "./errors.ts";

type Row = {
  id: string;
  title: string;
  content: JSONContent;
  version: number;
  updated_at: Date;
  access: Access;
  share_count: number;
  owner: User;
};

const columns = (withContent: boolean) => `
  d.id, d.title, d.version, d.updated_at, ${withContent ? "d.content," : ""}
  CASE WHEN d.owner_id = $1 THEN 'owner' ELSE s.role END AS access,
  (SELECT count(*)::int FROM document_shares WHERE document_id = d.id) AS share_count,
  json_build_object('id', o.id, 'name', o.name, 'email', o.email, 'color', o.color) AS owner`;

/** Every read goes through this join, so it only ever returns documents $1 may see. */
const VISIBLE_TO_USER = `
  FROM documents d
  JOIN users o ON o.id = d.owner_id
  LEFT JOIN document_shares s ON s.document_id = d.id AND s.user_id = $1
  WHERE (d.owner_id = $1 OR s.user_id IS NOT NULL)`;

const toSummary = (row: Row): DocumentSummary => ({
  id: row.id,
  title: row.title,
  access: row.access,
  owner: row.owner,
  updatedAt: row.updated_at.toISOString(),
  shareCount: row.share_count,
});

const RANK: Record<Access, number> = { viewer: 0, editor: 1, owner: 2 };

export function createDocumentStore(db: Db) {
  /**
   * Loads a document if the user has at least `needed` access. Someone with no
   * access gets a 404, so the API never confirms that a document exists.
   */
  async function get(userId: string, id: string, needed: Access = "viewer"): Promise<DocumentDetail> {
    const { rows } = await db.query<Row>(`SELECT ${columns(true)} ${VISIBLE_TO_USER} AND d.id = $2`, [userId, id]);
    const row = rows[0];
    if (!row) throw new HttpError(404, "not_found", "This document doesn't exist, or you don't have access to it.");
    if (RANK[row.access] < RANK[needed]) {
      const message = needed === "owner" ? "Only the owner can do that." : "You have view-only access to this document.";
      throw new HttpError(403, "forbidden", message);
    }
    return { ...toSummary(row), content: row.content, version: row.version };
  }

  return {
    get,

    async list(userId: string): Promise<DocumentSummary[]> {
      const { rows } = await db.query<Row>(
        `SELECT ${columns(false)} ${VISIBLE_TO_USER} ORDER BY d.updated_at DESC`,
        [userId],
      );
      return rows.map(toSummary);
    },

    async create(userId: string, title: string, content: JSONContent): Promise<DocumentDetail> {
      const { rows } = await db.query<{ id: string }>(
        "INSERT INTO documents (owner_id, title, content) VALUES ($1, $2, $3) RETURNING id",
        [userId, title, JSON.stringify(content)],
      );
      return get(userId, rows[0]!.id);
    },

    async rename(userId: string, id: string, title: string): Promise<DocumentDetail> {
      await get(userId, id, "editor");
      await db.query("UPDATE documents SET title = $2, updated_at = now() WHERE id = $1", [id, title]);
      return get(userId, id);
    },

    /** Saves only if nobody has saved since `baseVersion`; the check and write are one statement. */
    async saveContent(userId: string, id: string, content: JSONContent, baseVersion: number): Promise<DocumentDetail> {
      await get(userId, id, "editor");
      const { rows } = await db.query(
        `UPDATE documents SET content = $2, version = version + 1, updated_at = now()
         WHERE id = $1 AND version = $3 RETURNING id`,
        [id, JSON.stringify(content), baseVersion],
      );
      if (rows.length === 0) {
        throw new HttpError(409, "version_conflict", "Someone else changed this document while you were editing.");
      }
      return get(userId, id);
    },

    async remove(userId: string, id: string): Promise<void> {
      await get(userId, id, "owner");
      await db.query("DELETE FROM documents WHERE id = $1", [id]);
    },

    async listShares(userId: string, id: string): Promise<Share[]> {
      await get(userId, id);
      const { rows } = await db.query<User & { role: ShareRole }>(
        `SELECT u.*, s.role FROM document_shares s JOIN users u ON u.id = s.user_id
         WHERE s.document_id = $1 ORDER BY s.created_at, u.name`,
        [id],
      );
      return rows.map(({ role, ...user }) => ({ user, role }));
    },

    async share(userId: string, id: string, email: string, role: ShareRole): Promise<void> {
      const document = await get(userId, id, "owner");
      const { rows } = await db.query<User>("SELECT * FROM users WHERE email = lower($1)", [email]);
      const target = rows[0];
      if (!target) throw new HttpError(404, "unknown_user", `No one here uses ${email}.`);
      if (target.id === document.owner.id) throw new HttpError(400, "already_owner", "You already own this document.");
      await db.query(
        `INSERT INTO document_shares (document_id, user_id, role) VALUES ($1, $2, $3)
         ON CONFLICT (document_id, user_id) DO UPDATE SET role = excluded.role`,
        [id, target.id, role],
      );
    },

    /** The owner can remove anyone; everyone else can only remove themselves. */
    async unshare(userId: string, id: string, targetId: string): Promise<void> {
      await get(userId, id, targetId === userId ? "viewer" : "owner");
      await db.query("DELETE FROM document_shares WHERE document_id = $1 AND user_id = $2", [id, targetId]);
    },
  };
}
