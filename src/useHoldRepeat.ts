import { useCallback, useEffect, useRef } from 'react';

// Press and hold a button to keep repeating its action: one tap is one step, holding keeps stepping at a steady pace.
const FIRST_GAP_MS = 450; // pause after the first step before repeating starts
const EVERY_MS = 420; // time between repeats; longer than the card's exit animation (280ms) so each step lands

// Returns the handlers to spread onto a button. The action runs on press, then again while the button is held.
export function useHoldRepeat(action: () => void) {
  // Always call the latest action, so repeats see the current lesson state.
  const actionRef = useRef(action);
  actionRef.current = action;
  const timer = useRef<number | undefined>(undefined);

  const stop = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
  }, []);

  const start = useCallback(() => {
    stop();
    const step = (gap: number) => {
      actionRef.current();
      timer.current = window.setTimeout(() => step(EVERY_MS), gap);
    };
    step(FIRST_GAP_MS);
  }, [stop]);

  // Stop repeating if the button goes away while held.
  useEffect(() => stop, [stop]);

  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      start();
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    // Keyboard activation (Enter/Space on the focused button) sends a click with no pointer press, so it runs once here.
    onClick: (e: React.MouseEvent) => {
      if (e.detail === 0) actionRef.current();
    },
  };
}
