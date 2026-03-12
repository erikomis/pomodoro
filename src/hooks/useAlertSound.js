import { useEffect, useRef } from "react";

const BEEP_INTERVAL_MS = 4000;

/**
 * Plays a short beep at regular intervals while `active` is true.
 * Uses the Web Audio API — no backend needed.
 */
export function useAlertSound(active) {
  const ctxRef = useRef(null);
  const intervalRef = useRef(null);

  function beep() {
    try {
      if (!ctxRef.current || ctxRef.current.state === "closed") {
        ctxRef.current = new AudioContext();
      }
      const ctx = ctxRef.current;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.type = "sine";
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.35);
    } catch {}
  }

  useEffect(() => {
    if (!active) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
      return;
    }

    beep(); // imediato ao ativar
    intervalRef.current = setInterval(beep, BEEP_INTERVAL_MS);
    return () => {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    };
  }, [active]);
}
