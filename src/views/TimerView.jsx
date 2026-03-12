import { useState, useEffect, useRef, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import PostureIndicator from "../components/PostureIndicator";
import { usePosture } from "../hooks/usePosture";

function fmt(secs) {
  const m = Math.floor(secs / 60).toString().padStart(2, "0");
  const s = (secs % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

export default function TimerView({ config }) {
  const [phase, setPhase] = useState("work"); // "work" | "break"
  const [timeLeft, setTimeLeft] = useState(config.workDuration);
  const [running, setRunning] = useState(false);

  // Stats displayed in the session bar
  const [sessionPomodoros, setSessionPomodoros] = useState(0);
  const [sessionFocusSecs, setSessionFocusSecs] = useState(0);
  const [sessionGoodSecs, setSessionGoodSecs] = useState(0);

  // Dot progress toward the next long break
  const [pomodorosDone, setPomodorosDone] = useState(0);

  // Posture via WebSocket (falls back to HTTP polling)
  const { posture, angle } = usePosture(config, running && phase === "work");

  // ── Refs for use inside closures (avoid stale state) ──
  const phaseRef = useRef(phase);
  const postureRef = useRef(posture);
  const prevPostureRef = useRef(posture);
  const configRef = useRef(config);
  const pomodorosDoneRef = useRef(0);
  // Per-pomodoro accumulators (no re-render per tick)
  const pomoFocusRef = useRef(0);
  const pomoGoodRef = useRef(0);

  phaseRef.current = phase;
  postureRef.current = posture;
  configRef.current = config;

  // ── Notifications ──
  const notify = useCallback(async (title, body) => {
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

  // ── Phase-complete handler (via ref so the interval never goes stale) ──
  const onPhaseComplete = useRef(async () => {});
  onPhaseComplete.current = async () => {
    setRunning(false);
    const cfg = configRef.current;

    if (phaseRef.current === "work") {
      // Persist this pomodoro
      const session = {
        date: new Date().toISOString().slice(0, 10),
        timestamp: Math.floor(Date.now() / 1000),
        pomodoros: 1,
        focusSecs: pomoFocusRef.current,
        goodSecs: pomoGoodRef.current,
      };
      invoke("save_session", { session }).catch(console.error);

      // Update session display totals
      setSessionPomodoros((p) => p + 1);
      setSessionFocusSecs((s) => s + pomoFocusRef.current);
      setSessionGoodSecs((s) => s + pomoGoodRef.current);

      // Reset per-pomodoro accumulators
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

  // ── Notify on bad posture transition ──
  useEffect(() => {
    if (
      prevPostureRef.current !== "bad" &&
      posture === "bad" &&
      configRef.current.hardcoreMode
    ) {
      notify("Postura incorreta", "Endireite-se para continuar o Pomodoro.");
    }
    prevPostureRef.current = posture;
  }, [posture, notify]);

  // ── Timer tick ──
  // posture is in the dep array so the interval restarts when posture changes,
  // which allows the timer to unblock immediately when posture is corrected.
  useEffect(() => {
    if (!running) return;

    const id = setInterval(() => {
      const cfg = configRef.current;
      const blocked =
        cfg.hardcoreMode &&
        phaseRef.current === "work" &&
        postureRef.current === "bad";
      if (blocked) return;

      // Track per-pomodoro stats without extra state updates
      if (phaseRef.current === "work") {
        pomoFocusRef.current += 1;
        if (postureRef.current === "good") pomoGoodRef.current += 1;
      }

      setTimeLeft((t) => {
        if (t <= 1) {
          onPhaseComplete.current();
          return 0;
        }
        return t - 1;
      });
    }, 1000);

    return () => clearInterval(id);
  }, [running, posture]);

  // ── Reset ──
  const handleReset = () => {
    setRunning(false);
    setPhase("work");
    setTimeLeft(config.workDuration);
    setSessionPomodoros(0);
    setSessionFocusSecs(0);
    setSessionGoodSecs(0);
    setPomodorosDone(0);
    pomodorosDoneRef.current = 0;
    pomoFocusRef.current = 0;
    pomoGoodRef.current = 0;
  };

  const isBlocked =
    config.hardcoreMode && phase === "work" && running && posture === "bad";

  const focusScore =
    sessionFocusSecs > 0
      ? Math.round((sessionGoodSecs / sessionFocusSecs) * 100)
      : 0;

  const dotsTotal = config.pomodorosUntilLongBreak;
  const dotsFilled = pomodorosDone % dotsTotal;

  return (
    <div className="timer-view">
      <div className={`phase-badge ${phase}`}>
        {phase === "work" ? "Foco" : "Pausa"}
      </div>

      <div className={`timer-display ${isBlocked ? "blocked" : ""}`}>
        {fmt(timeLeft)}
      </div>

      {isBlocked && (
        <div className="blocked-msg">
          Endireite-se para continuar o Pomodoro.
        </div>
      )}

      <PostureIndicator posture={posture} angle={angle} />

      {/* Progress dots toward next long break */}
      <div className="pomo-dots">
        {Array.from({ length: dotsTotal }).map((_, i) => (
          <span
            key={i}
            className={`pomo-dot ${i < dotsFilled ? "filled" : ""}`}
          />
        ))}
      </div>

      <div className="controls">
        <button className="btn primary" onClick={() => setRunning((r) => !r)}>
          {running ? "Pausar" : "Iniciar"}
        </button>
        <button className="btn secondary" onClick={handleReset}>
          Resetar
        </button>
      </div>

      {/* In-session stats bar */}
      <div className="session-stats">
        <div className="stat">
          <span className="stat-value">{sessionPomodoros}</span>
          <span className="stat-label">Pomodoros</span>
        </div>
        <div className="stat">
          <span className="stat-value">
            {Math.round(sessionFocusSecs / 60)}m
          </span>
          <span className="stat-label">Foco</span>
        </div>
        <div className="stat">
          <span className="stat-value">{focusScore}%</span>
          <span className="stat-label">Score</span>
        </div>
      </div>
    </div>
  );
}
