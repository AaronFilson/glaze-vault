import { useEffect, useRef } from 'react';

/** ⌘S on a Mac, Ctrl+S elsewhere, as Save's tooltip says it. */
export const SAVE_KEYS =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘S' : 'Ctrl+S';

/** Saves the open record with ⌘S or Ctrl+S, as a desktop editor does. `save` is null while there is
 * nothing to save, or it may not be saved; the keys then do nothing (and the webview's own Save
 * page is never offered). */
export function useSaveShortcut(save: (() => void) | null) {
  const current = useRef(save);
  current.current = save;
  useEffect(() => {
    const pressed = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 's' || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      event.preventDefault();
      current.current?.();
    };
    window.addEventListener('keydown', pressed);
    return () => window.removeEventListener('keydown', pressed);
  }, []);
}
