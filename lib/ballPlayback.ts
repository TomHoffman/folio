/** Whether the hero is launching balls. Shared by the button that toggles it and the balls. */

let playing = true;
const listeners = new Set<() => void>();

export const ballPlayback = {
  isPlaying: () => playing,
  set(next: boolean) {
    if (next === playing) return;
    playing = next;
    listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
