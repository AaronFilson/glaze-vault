import { Icon } from '../Icon';

/** The top of an open record, kept in view as it scrolls: its name, what can be done with it, and
 * whether it is saved. */
export function EditorHead({
  children,
  actions,
  status
}: {
  /** The name: a field to type it in, or a heading. */
  children: React.ReactNode;
  actions: React.ReactNode;
  status?: React.ReactNode;
}) {
  return (
    <div className="editor-head">
      <div className="editor-title">{children}</div>
      <div className="editor-actions">{actions}</div>
      {status}
    </div>
  );
}

/** Saved when, as which revision; or that there are changes to save. Nothing for a new record not
 * yet changed. */
export function SaveStatus({
  current,
  changed
}: {
  current: { savedAt: number; number: number } | null;
  changed: boolean;
}) {
  if (!changed && !current) return null;
  return (
    <p className={changed ? 'editor-status changed' : 'editor-status'}>
      <Icon name={changed ? 'alert' : 'checkCircle'} size={14} />
      {changed
        ? current
          ? 'Unsaved changes'
          : 'Not saved yet'
        : `Saved ${new Date(current!.savedAt).toLocaleString()} · revision ${current!.number}`}
    </p>
  );
}
