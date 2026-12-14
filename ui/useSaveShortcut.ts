import { useEffect, useRef } from 'react';

/** ⌘S on a Mac, Ctrl+S elsewhere, as Save's tooltip says it. */
export const SAVE_KEYS =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘S' : 'Ctrl+S';

/** Saves the open record with ⌘S or Ctrl+S, as a desktop editor does. `save` is null while there is
 * nothing to save, or it may not be saved; the keys then do nothing (and the webview's own Save
 * page is never offered). Nor do they while a question is open (an alertdialog: unsaved changes on
 * leaving, deleting), which wants its own answer, or as a held key repeats. */
export function useSaveShortcut(save: (() => void) | null) {
  const current = useRef(save);
  current.current = save;
  useEffect(() => {
    const pressed = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 's' || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      event.preventDefault();
      if (event.repeat || document.querySelector('[role="alertdialog"]')) return;
      current.current?.();
    };
    window.addEventListener('keydown', pressed);
    return () => window.removeEventListener('keydown', pressed);
  }, []);
}
