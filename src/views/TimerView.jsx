import { useState, useEffect, useRef, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import PostureIndicator from "../components/PostureIndicator";
import { usePosture } from "../hooks/usePosture";
import { useDistractions } from "../hooks/useDistractions";
import { useAlertSound } from "../hooks/useAlertSound";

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
  const { posture, score } = usePosture(config, running && phase === "work");

  // Distraction monitoring (music / blocked apps)
  const { distractions, isDistracted } = useDistractions(
    config.focusMode ?? "none",
    running && phase === "work"
  );

  // ── Refs for use inside closures (avoid stale state) ──
  const phaseRef = useRef(phase);
  const postureRef = useRef(posture);
  const prevPostureRef = useRef(posture);
  const isDistractedRef = useRef(isDistracted);
  const prevDistractedRef = useRef(false);
  const configRef = useRef(config);
  const pomodorosDoneRef = useRef(0);
  // Per-pomodoro accumulators (no re-render per tick)
  const pomoFocusRef = useRef(0);
  const pomoGoodRef = useRef(0);

  phaseRef.current = phase;
  postureRef.current = posture;
  configRef.current = config;
  isDistractedRef.current = isDistracted;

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
      const focusSecs = Math.round(pomoFocusRef.current);
      const goodSecs  = Math.round(pomoGoodRef.current);
      const session = {
        date: new Date().toISOString().slice(0, 10),
        timestamp: Math.floor(Date.now() / 1000),
        pomodoros: 1,
        focusSecs,
        goodSecs,
      };
      invoke("save_session", { session }).catch(console.error);

      // Update session display totals
      setSessionPomodoros((p) => p + 1);
      setSessionFocusSecs((s) => s + focusSecs);
      setSessionGoodSecs((s) => s + goodSecs);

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

  // ── Notify on distraction detection ──
  useEffect(() => {
    if (!prevDistractedRef.current && isDistracted && running && phase === "work") {
      const names = [
        ...distractions.musicPaused,
        ...distractions.appsDetected,
      ].join(", ");
      notify(
        "Distração detectada",
        names ? `${names} pausado. Modo foco ativo.` : "Distração pausada. Modo foco ativo."
      );
    }
    prevDistractedRef.current = isDistracted;
  }, [isDistracted, running, phase, distractions, notify]);

  // ── Native Rust timer: listen for ticks emitted by the Rust background task ──
  // Registered once on mount. The Rust timer is unaffected by WebView throttling
  // so it keeps accurate time even when the window is minimised or in background.
  useEffect(() => {
    let unlistenFn;
    let active = true;

    listen("timer-tick", (event) => {
      const t = event.payload; // seconds remaining (already decremented by Rust)

      // Accumulate per-pomodoro stats — tick only fires when Rust is running
      // (i.e. not blocked), so every tick counts as one second of focused work.
      if (phaseRef.current === "work") {
        pomoFocusRef.current += 1;
        if (postureRef.current === "good") pomoGoodRef.current += 1;
      }

      setTimeLeft(t);

      if (t === 0) {
        onPhaseComplete.current();
      }
    }).then((fn) => {
      if (active) unlistenFn = fn;
      else fn(); // already unmounted — immediately unlisten
    });

    return () => {
      active = false;
      if (unlistenFn) unlistenFn();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Sync Rust timer with posture/distraction blocking ──
  // When the user is running but blocked, pause the Rust timer so it doesn't
  // count down. Resume immediately when the block clears.
  useEffect(() => {
    if (!running) return;

    const cfg = configRef.current;
    const blocked =
      (cfg.hardcoreMode && phaseRef.current === "work" && posture === "bad") ||
      (cfg.focusMode === "hardcore" && phaseRef.current === "work" && isDistracted);

    invoke(blocked ? "timer_pause" : "timer_resume");
  }, [posture, isDistracted, running]);

  // ── Reset ──
  const handleReset = () => {
    invoke("timer_reset");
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

  // ── Start / Pause ──
  const handleStartPause = () => {
    if (running) {
      invoke("timer_pause");
      setRunning(false);
    } else {
      invoke("timer_start", { duration: timeLeft });
      setRunning(true);
    }
  };

  const postureBlocked =
    config.hardcoreMode && phase === "work" && running && posture === "bad";

  const distractionBlocked =
    config.focusMode === "hardcore" && phase === "work" && running && isDistracted;

  const isBlocked = postureBlocked || distractionBlocked;

  // Toca bipe a cada 4s enquanto o timer estiver bloqueado.
  useAlertSound(isBlocked);

  const focusScore =
    sessionFocusSecs > 0
      ? Math.round((sessionGoodSecs / sessionFocusSecs) * 100)
      : 0;

  const dotsTotal = config.pomodorosUntilLongBreak;
  const dotsFilled = pomodorosDone % dotsTotal;

  // Build distraction label for the warning banner.
  const distractionLabel = [
    ...distractions.musicPaused,
    ...(distractions.musicDetected.filter(
      (a) => !distractions.musicPaused.includes(a)
    )),
    ...distractions.appsDetected,
  ].join(", ");

  return (
    <div className="timer-view">
      <div className={`phase-badge ${phase}`}>
        {phase === "work" ? "Foco" : "Pausa"}
      </div>

      <div className={`timer-display ${isBlocked ? "blocked" : ""}`}>
        {fmt(timeLeft)}
      </div>

      {postureBlocked && (
        <div className="blocked-msg">
          Endireite-se para continuar o Pomodoro.
        </div>
      )}

      {distractionBlocked && (
        <div className="blocked-msg distraction">
          {distractionLabel
            ? `${distractionLabel} — feche para continuar.`
            : "Feche as distrações para continuar."}
        </div>
      )}

      {/* Non-blocking distraction notice (deepFocus / videoAula modes) */}
      {!distractionBlocked &&
        isDistracted &&
        running &&
        phase === "work" &&
        config.focusMode !== "none" && (
          <div className="distraction-notice">
            {distractionLabel
              ? `${distractionLabel} pausado`
              : "Música pausada"}
          </div>
        )}

      <PostureIndicator posture={posture} score={score} />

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
        <button className="btn primary" onClick={handleStartPause}>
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
