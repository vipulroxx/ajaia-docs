import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import type { ReactNode } from "react";

type Command = { label: string; shortcut?: string; icon: ReactNode; active?: (editor: Editor) => boolean; run: (editor: Editor) => void; enabled?: (editor: Editor) => boolean };

const mark = (label: string, name: "bold" | "italic" | "underline" | "strike", shortcut: string, icon: ReactNode): Command => ({
  label,
  shortcut,
  icon,
  active: (editor) => editor.isActive(name),
  run: (editor) => editor.chain().focus().toggleMark(name).run(),
});

const GROUPS: Command[][] = [
  [
    mark("Bold", "bold", "B", <b>B</b>),
    mark("Italic", "italic", "I", <i>I</i>),
    mark("Underline", "underline", "U", <u>U</u>),
    mark("Strikethrough", "strike", "Shift+S", <s>S</s>),
  ],
  [
    {
      label: "Bulleted list",
      shortcut: "Shift+8",
      icon: <ListIcon />,
      active: (editor) => editor.isActive("bulletList"),
      run: (editor) => editor.chain().focus().toggleBulletList().run(),
    },
    {
      label: "Numbered list",
      shortcut: "Shift+7",
      icon: <ListIcon numbered />,
      active: (editor) => editor.isActive("orderedList"),
      run: (editor) => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      label: "Quote",
      shortcut: "Shift+B",
      icon: <span className="glyph">“</span>,
      active: (editor) => editor.isActive("blockquote"),
      run: (editor) => editor.chain().focus().toggleBlockquote().run(),
    },
  ],
  [
    { label: "Undo", shortcut: "Z", icon: <ArrowIcon />, run: (editor) => editor.chain().focus().undo().run(), enabled: (editor) => editor.can().undo() },
    { label: "Redo", shortcut: "Shift+Z", icon: <ArrowIcon forward />, run: (editor) => editor.chain().focus().redo().run(), enabled: (editor) => editor.can().redo() },
  ],
];

const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";

export function Toolbar({ editor }: { editor: Editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      block: ([1, 2, 3] as const).find((level) => editor.isActive("heading", { level })) ?? 0,
      active: GROUPS.map((group) => group.map((command) => command.active?.(editor) ?? false)),
      enabled: GROUPS.map((group) => group.map((command) => command.enabled?.(editor) ?? true)),
    }),
  });

  function setBlock(level: number) {
    const chain = editor.chain().focus();
    if (level === 0) chain.setParagraph().run();
    else chain.setHeading({ level: level as 1 | 2 | 3 }).run();
  }

  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      <select aria-label="Text style" value={state.block} onChange={(event) => setBlock(Number(event.target.value))}>
        <option value={0}>Normal text</option>
        <option value={1}>Heading 1</option>
        <option value={2}>Heading 2</option>
        <option value={3}>Heading 3</option>
      </select>
      {GROUPS.map((group, i) => (
        <div className="toolbar-group" key={i}>
          {group.map((command, j) => (
            <button
              key={command.label}
              type="button"
              className="tool"
              aria-label={command.label}
              aria-pressed={command.active ? state.active[i]![j] : undefined}
              title={command.shortcut ? `${command.label} (${MOD}${command.shortcut})` : command.label}
              disabled={!state.enabled[i]![j]}
              onMouseDown={(event) => event.preventDefault()} // keep the text selection
              onClick={() => command.run(editor)}
            >
              {command.icon}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

function ListIcon({ numbered = false }: { numbered?: boolean }) {
  return (
    <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
      {[4, 9, 14].map((y, i) =>
        numbered
          ? <text key={y} x="0" y={y + 2.4} fontSize="6.5" fill="currentColor">{i + 1}</text>
          : <circle key={y} cx="2.5" cy={y} r="1.5" fill="currentColor" />,
      )}
      <path d="M7 4h11M7 9h11M7 14h11" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function ArrowIcon({ forward = false }: { forward?: boolean }) {
  return (
    <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" style={forward ? { transform: "scaleX(-1)" } : undefined}>
      <path d="M6 3 2.5 6.5 6 10M3 6.5h7.5a4 4 0 0 1 0 8H6" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}
