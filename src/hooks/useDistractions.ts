import { useState, useEffect, useRef } from "react";
import type { FocusMode, DistractionResult } from "@/types";
import { api } from "@/types";

const EMPTY: DistractionResult = { musicDetected: [], musicPaused: [], appsDetected: [] };
const POLL_INTERVAL_MS = 5000;

export function useDistractions(
  focusMode: FocusMode,
  active: boolean
): { distractions: DistractionResult; isDistracted: boolean } {
  const [distractions, setDistractions] = useState<DistractionResult>(EMPTY);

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
        const result = await api.checkAndPauseDistractions(focusModeRef.current);
        setDistractions(result);
      } catch {
        setDistractions(EMPTY);
      }
    };

    check();
    const id = setInterval(check, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [focusMode, active]);

  const isDistracted =
    distractions.musicDetected.length > 0 || distractions.appsDetected.length > 0;

  return { distractions, isDistracted };
}
