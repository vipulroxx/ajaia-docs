import type { JSONContent } from "@tiptap/core";

const text = (value: string, mark?: string): JSONContent => ({
  type: "text",
  text: value,
  ...(mark ? { marks: [{ type: mark }] } : {}),
});
const paragraph = (...content: JSONContent[]): JSONContent => ({ type: "paragraph", content });
const heading = (value: string): JSONContent => ({ type: "heading", attrs: { level: 2 }, content: [text(value)] });
const item = (...content: JSONContent[]): JSONContent => ({ type: "listItem", content: [paragraph(...content)] });

export const WELCOME_CONTENT: JSONContent = {
  type: "doc",
  content: [
    paragraph(
      text("Ava owns this document. "),
      text("Ben can edit it", "bold"),
      text(" and "),
      text("Priya can only view it", "italic"),
      text("."),
    ),
    heading("Try it out"),
    {
      type: "orderedList",
      content: [
        item(text("Format some text with the toolbar or the usual shortcuts.")),
        item(text("Import a .txt, .md or .docx file from the home page.")),
        item(text("Open Share, then sign in as someone else in a private window.")),
      ],
    },
    heading("Good to know"),
    {
      type: "bulletList",
      content: [
        item(text("Changes save automatically.")),
        item(text("If two people edit at once, nobody's work is silently overwritten.")),
      ],
    },
  ],
};
