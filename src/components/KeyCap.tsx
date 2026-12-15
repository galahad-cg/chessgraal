/** Key of a shortcut: in its button, or in a help text when the action has no button. */
export default function KeyCap({ children }: { children: string }) {
  return <kbd className="key-cap" aria-hidden="true">{children}</kbd>;
}
