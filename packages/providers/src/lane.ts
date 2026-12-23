/** Questions sent to one model at the same time. A whole application needs two or three. */
const WIDE = 3;

/** Lets a few tasks run at once, and only one at a time after `narrow`. */
export function createLane() {
  const line = new Set<() => void>();
  let room = WIDE;
  let busy = 0;
  const next = () => {
    for (const enter of line) {
      if (busy >= room) return;
      line.delete(enter);
      busy++;
      enter();
    }
  };
  /** Resolves when there is room, or fails at once when cancelled, without holding a place. */
  const turn = (signal: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
      if (signal.aborted) return reject(signal.reason);
      const leave = () => {
        line.delete(enter);
        reject(signal.reason);
      };
      const enter = () => {
        signal.removeEventListener("abort", leave);
        resolve();
      };
      signal.addEventListener("abort", leave, { once: true });
      line.add(enter);
      next();
    });
  return {
    /** The provider said to slow down. */
    narrow() {
      room = 1;
    },
    async run<T>(signal: AbortSignal, task: () => Promise<T>): Promise<T> {
      await turn(signal);
      try {
        return await task();
      } finally {
        busy--;
        next();
      }
    },
  };
}
