import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../server/app.ts";
import { openDb, type Db } from "../server/db.ts";
import type { DocumentDetail, DocumentSummary } from "../shared/types.ts";

let db: Db;
let app: ReturnType<typeof createApp>;
type Agent = ReturnType<typeof request.agent>;
let ava: Agent, ben: Agent, priya: Agent;

async function signIn(userId: string) {
  const agent = request.agent(app);
  await agent.post("/api/session").send({ userId }).expect(200);
  return agent;
}

const doc = (text: string, marks: string[] = []) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text, ...(marks.length && { marks: marks.map((type) => ({ type })) }) }] }],
});

async function createDoc(agent: Agent, title = "Plan"): Promise<DocumentDetail> {
  return (await agent.post("/api/documents").send({ title }).expect(201)).body;
}
const share = (agent: Agent, id: string, email: string, role: string) =>
  agent.put(`/api/documents/${id}/shares`).send({ email, role });
const save = (agent: Agent, id: string, content: unknown, baseVersion = 1) =>
  agent.put(`/api/documents/${id}/content`).send({ content, baseVersion });

beforeAll(async () => {
  db = await openDb({}); // in-memory Postgres: same SQL as production
  app = createApp({ db, sessionSecret: "test" });
  [ava, ben, priya] = await Promise.all([signIn("ava"), signIn("ben"), signIn("priya")]);
});
afterAll(() => db.close());

describe("sessions", () => {
  it("rejects missing and forged sessions", async () => {
    await request(app).get("/api/documents").expect(401);
    const forged = `session=ava.${Date.now() + 60_000}.not-a-real-signature`;
    await request(app).get("/api/documents").set("Cookie", forged).expect(401);
  });
});

describe("editing", () => {
  it("keeps title and formatting after reopening", async () => {
    const { id } = await createDoc(ava);
    const content = {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Goals" }] },
        ...doc("Ship it", ["bold", "italic", "underline"]).content,
        { type: "bulletList", content: [{ type: "listItem", content: doc("One").content }] },
      ],
    };
    await save(ava, id, content).expect(200);
    await ava.put(`/api/documents/${id}/title`).send({ title: "  Q3 plan " }).expect(200);

    const reopened: DocumentDetail = (await ava.get(`/api/documents/${id}`).expect(200)).body;
    expect(reopened.title).toBe("Q3 plan");
    expect(reopened.content).toMatchObject(content);
  });

  it("rejects blank titles and content outside the editor schema", async () => {
    const { id } = await createDoc(ava);
    await ava.put(`/api/documents/${id}/title`).send({ title: "   " }).expect(400);
    await save(ava, id, { type: "doc", content: [{ type: "script" }] }).expect(400);
    await save(ava, id, "<p>html</p>").expect(400);
  });

  it("refuses a stale save instead of overwriting newer work", async () => {
    const { id } = await createDoc(ava);
    await share(ava, id, "ben@example.com", "editor").expect(200);
    await save(ben, id, doc("Ben's edit"), 1).expect(200);

    const stale = await save(ava, id, doc("Ava's stale edit"), 1).expect(409);
    expect(stale.body.code).toBe("version_conflict");
    const current: DocumentDetail = (await ava.get(`/api/documents/${id}`)).body;
    expect(current.content).toMatchObject(doc("Ben's edit"));
    expect(current.version).toBe(2);
  });

  it("lets exactly one of two simultaneous saves win", async () => {
    const { id } = await createDoc(ava);
    const results = await Promise.all([save(ava, id, doc("A")), save(ava, id, doc("B"))]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
  });
});

describe("sharing", () => {
  it("hides a document from people it isn't shared with", async () => {
    const { id } = await createDoc(ava);
    await ben.get(`/api/documents/${id}`).expect(404);
    await save(ben, id, doc("x")).expect(404);
    await ben.delete(`/api/documents/${id}`).expect(404);
    await ben.get(`/api/documents/${id}/shares`).expect(404);
    const list: DocumentSummary[] = (await ben.get("/api/documents")).body;
    expect(list.some((item) => item.id === id)).toBe(false);
  });

  it("lets a viewer read but not change anything", async () => {
    const { id } = await createDoc(ava);
    await share(ava, id, "priya@example.com", "viewer").expect(200);
    expect((await priya.get(`/api/documents/${id}`).expect(200)).body).toMatchObject({ access: "viewer", owner: { id: "ava" } });
    await save(priya, id, doc("x")).expect(403);
    await priya.put(`/api/documents/${id}/title`).send({ title: "x" }).expect(403);
    await share(priya, id, "ben@example.com", "editor").expect(403);
  });

  it("lets an editor edit but not delete, re-share or remove others", async () => {
    const { id } = await createDoc(ava);
    await share(ava, id, "ben@example.com", "editor").expect(200);
    await share(ava, id, "priya@example.com", "viewer").expect(200);
    await save(ben, id, doc("ok")).expect(200);
    await ben.delete(`/api/documents/${id}`).expect(403);
    await share(ben, id, "ben@example.com", "viewer").expect(403);
    await ben.delete(`/api/documents/${id}/shares/priya`).expect(403);
  });

  it("applies role changes, removal and leaving immediately", async () => {
    const { id } = await createDoc(ava);
    await share(ava, id, "BEN@example.com", "editor").expect(200);
    const changed = await share(ava, id, "ben@example.com", "viewer").expect(200);
    expect(changed.body).toHaveLength(1);
    await save(ben, id, doc("x")).expect(403);
    await ava.delete(`/api/documents/${id}/shares/ben`).expect(204);
    await ben.get(`/api/documents/${id}`).expect(404);

    await share(ava, id, "priya@example.com", "viewer").expect(200);
    await priya.delete(`/api/documents/${id}/shares/priya`).expect(204);
    await priya.get(`/api/documents/${id}`).expect(404);
  });

  it("explains invalid share targets", async () => {
    const { id } = await createDoc(ava);
    await share(ava, id, "nobody@example.com", "viewer").expect(404);
    await share(ava, id, "ava@example.com", "viewer").expect(400);
    await share(ava, id, "not-an-email", "viewer").expect(400);
    await share(ava, id, "ben@example.com", "owner").expect(400);
  });
});

describe("import", () => {
  const upload = (name: string, data: Buffer | string) =>
    ava.post("/api/documents/import").attach("file", Buffer.from(data), name);

  it("converts Markdown and strips unsafe markup", async () => {
    const markdown = "# Notes\n\nSome **bold** text\n\n1. First\n\n[bad](javascript:alert(1))<script>alert(1)</script>";
    const { body } = await upload("Team notes.md", markdown).expect(201);
    expect(body.title).toBe("Team notes");
    expect(body.content.content[0]).toMatchObject({ type: "heading", attrs: { level: 1 } });
    expect(body.content.content[1].content[1]).toMatchObject({ text: "bold", marks: [{ type: "bold" }] });
    expect(body.content.content[2].type).toBe("orderedList");
    expect(JSON.stringify(body.content)).not.toMatch(/script|alert/);
  });

  it("converts Word documents, including underline", async () => {
    const file = await Packer.toBuffer(
      new Document({
        sections: [
          {
            children: [
              new Paragraph({ text: "Brief", heading: HeadingLevel.HEADING_1 }),
              new Paragraph({ children: [new TextRun({ text: "Key", bold: true }), new TextRun({ text: " line", underline: {} })] }),
            ],
          },
        ],
      }),
    );
    const { body } = await upload("Brief.docx", file).expect(201);
    expect(body.content.content).toMatchObject([
      { type: "heading", content: [{ text: "Brief" }] },
      { type: "paragraph", content: [{ text: "Key", marks: [{ type: "bold" }] }, { text: " line", marks: [{ type: "underline" }] }] },
    ]);
  });

  it("keeps plain text literal and accepts empty files", async () => {
    const { body } = await upload("a.txt", "<b>raw</b>\r\n\r\nnext").expect(201);
    expect(body.content.content.map((node: any) => node.content?.[0].text)).toEqual(["<b>raw</b>", undefined, "next"]);
    await upload("empty.md", "").expect(201);
  });

  it("rejects unsupported, damaged, binary and oversized files", async () => {
    await upload("photo.png", "x").expect(415);
    await upload("broken.docx", "not a zip").expect(422);
    await upload("binary.txt", Buffer.from([0xff, 0xfe, 0x00])).expect(422);
    await upload("big.txt", "x".repeat(2 * 1024 * 1024 + 1)).expect(413);
    await ava.post("/api/documents/import").expect(400);
  });
});
