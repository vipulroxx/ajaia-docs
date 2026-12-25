import { getSchema, type JSONContent } from "@tiptap/core";
import { generateJSON } from "@tiptap/html/server";
import mammoth from "mammoth";
import { marked } from "marked";
import path from "node:path";
import sanitizeHtml from "sanitize-html";
import { editorExtensions } from "../shared/editorSchema.ts";
import { MAX_TITLE_LENGTH } from "../shared/types.ts";
import { HttpError } from "./errors.ts";

const schema = getSchema(editorExtensions);

export const EMPTY_CONTENT: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

/** Rejects anything that is not a well-formed document in the editor's schema. */
export function parseContent(input: unknown): JSONContent {
  try {
    const node = schema.nodeFromJSON(input);
    node.check();
    if (node.type !== schema.topNodeType) throw new Error("Not a document node");
    return node.toJSON() as JSONContent;
  } catch {
    throw new HttpError(400, "invalid_content", "This document's content is not in a supported format.");
  }
}

/** Turns an uploaded .txt, .md or .docx file into a title and editor content. */
export async function importFile(filename: string, data: Buffer): Promise<{ title: string; content: JSONContent }> {
  const extension = path.extname(filename).toLowerCase();
  const title = path.basename(filename, path.extname(filename)).trim().slice(0, MAX_TITLE_LENGTH) || "Untitled document";

  switch (extension) {
    case ".txt":
      return { title, content: textToContent(decodeText(data)) };
    case ".md":
      return { title, content: htmlToContent(await marked.parse(decodeText(data))) };
    case ".docx":
      return { title, content: htmlToContent(await docxToHtml(data)) };
    default:
      throw new HttpError(415, "unsupported_file", "That file type isn't supported. Use a .txt, .md or .docx file.");
  }
}

function decodeText(data: Buffer): string {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(data);
    if (text.includes("\0")) throw new Error("Binary data");
    return text;
  } catch {
    throw new HttpError(422, "unreadable_file", "That file isn't readable as UTF-8 text.");
  }
}

function textToContent(text: string): JSONContent {
  const content = text
    .replace(/\r\n?/g, "\n")
    .trimEnd()
    .split("\n")
    .map((line): JSONContent => (line ? { type: "paragraph", content: [{ type: "text", text: line }] } : { type: "paragraph" }));
  return parseContent({ type: "doc", content });
}

async function docxToHtml(data: Buffer): Promise<string> {
  try {
    // Mammoth ignores underline by default because it can be confused with links.
    const result = await mammoth.convertToHtml({ buffer: data }, { styleMap: ["u => u"] });
    return result.value;
  } catch {
    throw new HttpError(422, "unreadable_file", "That .docx file couldn't be read. It may be damaged or password-protected.");
  }
}

function htmlToContent(html: string): JSONContent {
  // Uploaded files are untrusted: strip to known tags before any DOM sees them.
  const safe = sanitizeHtml(html, {
    allowedTags: [
      ...["h1", "h2", "h3", "h4", "h5", "h6", "p", "br", "hr", "ul", "ol", "li", "blockquote", "pre", "code"],
      ...["strong", "b", "em", "i", "u", "s", "del", "a", "table", "tbody", "thead", "tr", "td", "th"],
    ],
    allowedAttributes: { a: ["href"], ol: ["start"] },
    allowedSchemes: ["http", "https", "mailto"],
    // The editor has three heading levels, so keep deeper ones as headings.
    transformTags: { h4: "h3", h5: "h3", h6: "h3" },
  });
  return parseContent(safe.trim() ? generateJSON(safe, editorExtensions) : EMPTY_CONTENT);
}
