type Listener = () => void;

const listeners = new Set<Listener>();

/**
 * Requests any mounted FindBrowse screen to open its MatcherSheet immediately.
 * Returns `true` if at least one active listener handled the request.
 */
export function requestOpenMatcher(): boolean {
  if (listeners.size === 0) return false;
  for (const listener of listeners) {
    listener();
  }
  return true;
}

export function subscribeOpenMatcher(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
