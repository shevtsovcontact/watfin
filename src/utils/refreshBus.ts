type Listener = () => void;
const listeners = new Set<Listener>();

export function onRefreshStats(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function emitRefreshStats(): void {
  listeners.forEach((fn) => fn());
}
