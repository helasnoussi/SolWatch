import { Fragment, type ReactNode } from "react";

/**
 * A translated sentence with elements in it: each {name} in `text` is
 * replaced by `slots[name]` (a link, an email…), wherever the language puts it.
 */
export function SlotText({ text, slots }: { text: string; slots: Record<string, ReactNode> }) {
  const parts = text.split(/\{(\w+)\}/);
  return (
    <>
      {parts.map((part, i) => (
        // Odd parts are the placeholder names.
        <Fragment key={i}>{i % 2 ? (slots[part] ?? `{${part}}`) : part}</Fragment>
      ))}
    </>
  );
}
