import { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";

const EMPTY = { musicDetected: [], musicPaused: [], appsDetected: [] };
const POLL_INTERVAL_MS = 5000;

/**
 * Polls check_and_pause_distractions while the session is active.
 *
 * @param {string} focusMode  - "none" | "deepFocus" | "videoAula" | "hardcore"
 * @param {boolean} active    - true only during a running work phase
 */
export function useDistractions(focusMode, active) {
  const [distractions, setDistractions] = useState(EMPTY);

  // Keep latest values accessible inside the setInterval callback.
  const focusModeRef = useRef(focusMode);
  const activeRef = useRef(active);
  focusModeRef.current = focusMode;
  activeRef.current = active;

  useEffect(() => {
    if (!active || focusMode === "none") {
      setDistractions(EMPTY);
      return;
    }

    const check = async () => {
      if (!activeRef.current) return;
      try {
        const result = await invoke("check_and_pause_distractions", {
          focusMode: focusModeRef.current,
        });
        setDistractions(result);
      } catch {
        setDistractions(EMPTY);
      }
    };

    check(); // immediate first check
    const id = setInterval(check, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [focusMode, active]);

  const isDistracted =
    distractions.musicDetected.length > 0 ||
    distractions.appsDetected.length > 0;

  return { distractions, isDistracted };
}
