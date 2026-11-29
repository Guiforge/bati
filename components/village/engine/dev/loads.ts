import { createContext, useContext, useEffect } from "react";

export type LoadReport = {
  register(key: string): void;
  settle(key: string): void;
};

const NOOP: LoadReport = { register: () => undefined, settle: () => undefined };
export const LoadReportContext = createContext<LoadReport>(NOOP);

/** A gate: keys registered before seal() are the first frame; `settled` resolves once each of them settled (immediately if none). Keys registered after seal are ignored. */
export function loadGate(): {
  report: LoadReport;
  seal(skip?: (key: string) => boolean): void;
  settled: Promise<void>;
} {
  const pending = new Set<string>();
  let sealed = false;
  let done: () => void = () => undefined;
  const settled = new Promise<void>((resolve) => {
    done = resolve;
  });
  const check = () => {
    if (sealed && pending.size === 0) done();
  };
  return {
    settled,
    report: {
      register(key) {
        if (sealed) return;
        pending.add(key);
      },
      settle(key) {
        if (!pending.delete(key)) return;
        check();
      },
    },
    // A skipped key is a host the first frame does not show: it still loads, it just does not hold `settled`.
    seal(skip) {
      if (skip) for (const key of pending) if (skip(key)) pending.delete(key);
      sealed = true;
      check();
    },
  };
}

/** Registers `key` in the gate above on mount; returns the settle call (a second call counts once). */
export function useLoadReport(key: string): () => void {
  const report = useContext(LoadReportContext);
  // Unmounting before the load counts as settled: nothing is left to wait for.
  useEffect(() => {
    report.register(key);
    return () => report.settle(key);
  }, [report, key]);
  return () => report.settle(key);
}
