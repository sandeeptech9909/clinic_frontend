import { Fragment, type ReactNode } from "react";

/**
 * Renders a message the way WhatsApp does: *bold*, _italic_, ~strike~, `code`, links, and line breaks.
 * Text is never injected as HTML, so a patient's message cannot run code on the desk screen.
 */
export function WhatsAppText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <>
      {lines.map((line, index) => (
        <Fragment key={index}>
          {index > 0 ? <br /> : null}
          {formatLine(line)}
        </Fragment>
      ))}
    </>
  );
}

const TOKEN = /(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|`[^`\n]+`|https?:\/\/[^\s]+)/g;

function formatLine(line: string): ReactNode[] {
  const parts = line.split(TOKEN).filter((part) => part !== "");
  return parts.map((part, index) => {
    if (/^https?:\/\//.test(part)) {
      return (
        <a
          key={index}
          href={part}
          target="_blank"
          rel="noreferrer noopener"
          className="break-all text-sky-700 underline underline-offset-2 dark:text-sky-300"
        >
          {part}
        </a>
      );
    }
    const inner = part.slice(1, -1);
    if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) return <strong key={index}>{inner}</strong>;
    if (part.length > 2 && part.startsWith("_") && part.endsWith("_")) return <em key={index}>{inner}</em>;
    if (part.length > 2 && part.startsWith("~") && part.endsWith("~")) return <s key={index}>{inner}</s>;
    if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={index} className="rounded bg-black/5 px-1 font-mono text-[0.85em] dark:bg-white/10">
          {inner}
        </code>
      );
    }
    return <Fragment key={index}>{part}</Fragment>;
  });
}

/** The first line of a message without formatting marks, for the chat list preview. */
export function plainPreview(text: string) {
  const line = text.split("\n").find((row) => row.trim()) ?? "";
  return line.replace(/[*_~`]/g, "").trim();
}
