import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { jourDe } from "@/components/village/walkers";
import { nextBandEdge } from "@/src/village/light";

/**
 * The village's own clock for the light: re-renders the screen at the next band edge (so the band, read at render,
 * turns while the screen stays on) and on the return to the app, and returns the day read at that moment.
 * One timer to the next edge, re-armed after it fires and after the return to the app: Android delays timers in the
 * background, so the return re-reads instead of trusting the timer.
 */
export function useDayTurn(dayOnly: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      clearTimeout(timer);
      const edge = nextBandEdge(new Date(), { dayOnly });
      if (edge === null) return;
      timer = setTimeout(() => {
        setNow(Date.now());
        arm();
      }, edge.getTime() - Date.now());
    };
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      setNow(Date.now());
      arm();
    });
    arm();
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [dayOnly]);
  return jourDe(now, new Date(now).getTimezoneOffset());
}
