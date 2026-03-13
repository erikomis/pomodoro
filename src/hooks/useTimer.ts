import { useState, useEffect, useRef, useCallback } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import type { AppConfig } from "@/types";
import { api } from "@/types";
import { usePosture } from "./usePosture";
import { useDistractions } from "./useDistractions";
import { useAlertSound } from "./useAlertSound";

export function useTimer(config: AppConfig) {
  const [phase, setPhase] = useState<"work" | "break">("work");
  const [timeLeft, setTimeLeft] = useState(config.workDuration);
  const [running, setRunning] = useState(false);
  const [sessionPomodoros, setSessionPomodoros] = useState(0);
  const [sessionFocusSecs, setSessionFocusSecs] = useState(0);
  const [sessionGoodSecs, setSessionGoodSecs] = useState(0);
  const [pomodorosDone, setPomodorosDone] = useState(0);

  const { posture, score } = usePosture(config, running && phase === "work");
  const { distractions, isDistracted } = useDistractions(
    config.focusMode ?? "none",
    running && phase === "work"
  );

  const phaseRef = useRef(phase);
  const postureRef = useRef(posture);
  const prevPostureRef = useRef(posture);
  const isDistractedRef = useRef(isDistracted);
  const prevDistractedRef = useRef(false);
  const configRef = useRef(config);
  const runningRef = useRef(running);
  const pomodorosDoneRef = useRef(0);
  const pomoFocusRef = useRef(0);
  const pomoGoodRef = useRef(0);

  phaseRef.current = phase;
  postureRef.current = posture;
  configRef.current = config;
  runningRef.current = running;
  isDistractedRef.current = isDistracted;

  // ---------------------------------------------------------------------------
  // Notifications
  // ---------------------------------------------------------------------------

  const notify = useCallback(async (title: string, body: string) => {
    if (!configRef.current.notificationsEnabled) return;
    try {
      let ok = await isPermissionGranted();
      if (!ok) {
        const perm = await requestPermission();
        ok = perm === "granted";
      }
      if (ok) sendNotification({ title, body });
    } catch {}
  }, []);

  // ---------------------------------------------------------------------------
  // Phase completion
  // ---------------------------------------------------------------------------

  const onPhaseComplete = useRef(async () => {});
  onPhaseComplete.current = async () => {
    setRunning(false);
    const cfg = configRef.current;

    if (phaseRef.current === "work") {
      const focusSecs = Math.round(pomoFocusRef.current);
      const goodSecs = Math.round(pomoGoodRef.current);
      api.saveSession({
        date: new Date().toISOString().slice(0, 10),
        timestamp: Math.floor(Date.now() / 1000),
        pomodoros: 1,
        focusSecs,
        goodSecs,
      }).catch(console.error);

      setSessionPomodoros((p) => p + 1);
      setSessionFocusSecs((s) => s + focusSecs);
      setSessionGoodSecs((s) => s + goodSecs);
      pomoFocusRef.current = 0;
      pomoGoodRef.current = 0;

      const newDone = pomodorosDoneRef.current + 1;
      pomodorosDoneRef.current = newDone;
      setPomodorosDone(newDone);

      const isLong = newDone % cfg.pomodorosUntilLongBreak === 0;
      await notify(
        "Pomodoro completo!",
        isLong ? "Hora de uma pausa longa. Você merece!" : "Hora de descansar."
      );
      setPhase("break");
      setTimeLeft(isLong ? cfg.longBreakDuration : cfg.breakDuration);
    } else {
      await notify("Pausa encerrada", "Hora de voltar ao foco!");
      setPhase("work");
      setTimeLeft(cfg.workDuration);
    }
  };

  // ---------------------------------------------------------------------------
  // Sync idle display when config durations change
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (runningRef.current) return;
    setTimeLeft(phaseRef.current === "work" ? config.workDuration : config.breakDuration);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.workDuration, config.breakDuration]);

  // ---------------------------------------------------------------------------
  // Posture / distraction side-effects
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (prevPostureRef.current !== "bad" && posture === "bad" && configRef.current.hardcoreMode) {
      notify("Postura incorreta", "Endireite-se para continuar o Pomodoro.");
    }
    prevPostureRef.current = posture;
  }, [posture, notify]);

  useEffect(() => {
    if (!prevDistractedRef.current && isDistracted && running && phase === "work") {
      const names = [...distractions.musicPaused, ...distractions.appsDetected].join(", ");
      notify(
        "Distração detectada",
        names ? `${names} pausado. Modo foco ativo.` : "Distração pausada. Modo foco ativo."
      );
    }
    prevDistractedRef.current = isDistracted;
  }, [isDistracted, running, phase, distractions, notify]);

  // ---------------------------------------------------------------------------
  // Native timer tick
  // ---------------------------------------------------------------------------

  useEffect(() => {
    let unlistenFn: (() => void) | undefined;
    let active = true;

    listen<number>("timer-tick", (event) => {
      const t = event.payload;
      if (phaseRef.current === "work") {
        pomoFocusRef.current += 1;
        if (postureRef.current === "good") pomoGoodRef.current += 1;
      }
      setTimeLeft(t);
      if (t === 0) onPhaseComplete.current();
    }).then((fn) => {
      if (active) unlistenFn = fn;
      else fn();
    });

    return () => {
      active = false;
      if (unlistenFn) unlistenFn();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------------------
  // Posture / distraction blocking
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (!running) return;
    const cfg = configRef.current;
    const blocked =
      (cfg.hardcoreMode && phaseRef.current === "work" && posture === "bad") ||
      (cfg.focusMode === "hardcore" && phaseRef.current === "work" && isDistracted);
    api[blocked ? "timerPause" : "timerResume"]();
  }, [posture, isDistracted, running]);

  // ---------------------------------------------------------------------------
  // Alert sound
  // ---------------------------------------------------------------------------

  const postureBlocked = config.hardcoreMode && phase === "work" && running && posture === "bad";
  const distractionBlocked =
    config.focusMode === "hardcore" && phase === "work" && running && isDistracted;
  const isBlocked = postureBlocked || distractionBlocked;

  useAlertSound(isBlocked);

  // ---------------------------------------------------------------------------
  // Handlers
  // ---------------------------------------------------------------------------

  const handleStartPause = () => {
    if (running) {
      api.timerPause();
      setRunning(false);
    } else {
      api.timerStart(timeLeft);
      setRunning(true);
    }
  };

  const handleReset = () => {
    api.timerReset();
    setRunning(false);
    setPhase("work");
    setTimeLeft(configRef.current.workDuration);
    setSessionPomodoros(0);
    setSessionFocusSecs(0);
    setSessionGoodSecs(0);
    setPomodorosDone(0);
    pomodorosDoneRef.current = 0;
    pomoFocusRef.current = 0;
    pomoGoodRef.current = 0;
  };

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  return {
    phase,
    timeLeft,
    running,
    posture,
    score,
    distractions,
    isDistracted,
    isBlocked,
    postureBlocked,
    distractionBlocked,
    pomodorosDone,
    sessionPomodoros,
    sessionFocusSecs,
    sessionGoodSecs,
    handleStartPause,
    handleReset,
  };
}

export type TimerState = ReturnType<typeof useTimer>;
