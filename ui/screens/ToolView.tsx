// What the views for the recipe tools share (docs/adr/0041-recipe-tools-from-the-core.md): their heading
// takes the focus when one opens, what they worked out is dropped when what it came from changes, and
// they say when they started again with a newer revision of their recipe.
import { useEffect, useRef, type DependencyList } from 'react';

/** For a view's heading: given the focus when the view opens, so a keyboard or a screen reader starts
 * from its top rather than from the button that opened it, which is gone. */
export function useHeadingFocus<Element extends HTMLElement = HTMLHeadingElement>() {
  const heading = useRef<Element>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return heading;
}

/** Calls `stale` when any of `deps` changes after the view opened, as when a sync brings a material
 * changed elsewhere: what was worked out from the old is dropped, and what was chosen stays. */
export function useStaleOn(deps: DependencyList, stale: () => void) {
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) stale();
    opened.current = true;
    // `stale` is the view's own, new each render; only the deps say what it came from.
  }, deps);
}

/** Said when a tool started again because a newer revision of its recipe came from another computer. */
export function StartedAgain() {
  return (
    <p className="hint started-again" role="status">
      A newer revision of this recipe came from another computer, so this started again from it.
    </p>
  );
}
