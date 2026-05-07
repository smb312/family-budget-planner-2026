"use client";
import * as React from "react";

export type SaveState = "idle" | "saving" | "saved" | "error";

interface Options<T> {
  delay?: number;
  onSave: (value: T) => Promise<void>;
}

/**
 * Returns a setter that debounces and persists the latest value.
 * Tracks save state for the SaveIndicator.
 */
export function useAutoSave<T>(initial: T, { delay = 600, onSave }: Options<T>) {
  const [value, setValue] = React.useState<T>(initial);
  const [state, setState] = React.useState<SaveState>("idle");
  const latest = React.useRef<T>(initial);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSaveRef = React.useRef(onSave);
  onSaveRef.current = onSave;

  const flush = React.useCallback(async () => {
    setState("saving");
    try {
      await onSaveRef.current(latest.current);
      setState("saved");
      setTimeout(() => setState((s) => (s === "saved" ? "idle" : s)), 1500);
    } catch (e) {
      console.error(e);
      setState("error");
    }
  }, []);

  const update = React.useCallback(
    (next: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const computed = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
        latest.current = computed;
        return computed;
      });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, delay);
    },
    [delay, flush]
  );

  // Cleanup
  React.useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  return { value, setValue: update, state, flushNow: flush };
}
