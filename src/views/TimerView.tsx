import type { AppConfig } from "@/types";
import type { TimerState } from "@/hooks/useTimer";
import { cn } from "@/lib/cn";
import PostureIndicator from "../components/PostureIndicator";

function fmt(secs: number): string {
  const m = Math.floor(secs / 60).toString().padStart(2, "0");
  const s = (secs % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

interface Props {
  timer: TimerState;
  config: AppConfig;
}

export default function TimerView({ timer, config }: Props) {
  const {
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
  } = timer;

  const focusScore =
    sessionFocusSecs > 0 ? Math.round((sessionGoodSecs / sessionFocusSecs) * 100) : 0;

  const dotsTotal = config.pomodorosUntilLongBreak;
  const dotsFilled = pomodorosDone % dotsTotal;

  const distractionLabel = [
    ...distractions.musicPaused,
    ...distractions.musicDetected.filter((a) => !distractions.musicPaused.includes(a)),
    ...distractions.appsDetected,
  ].join(", ");

  return (
    <div className="flex flex-col items-center gap-4 bg-surface border border-border rounded-2xl px-5 pt-5 pb-5 shadow-[0_18px_40px_rgba(15,23,42,0.7)]">
      {/* Phase badge */}
      <div
        className={cn(
          "text-[0.6875rem] font-bold uppercase tracking-widest px-3.5 py-1 rounded-full border-[1.5px]",
          phase === "work"
            ? "text-[#818cf8] border-[#818cf8] bg-[#818cf8]/10"
            : "text-good border-good bg-good/10"
        )}
      >
        {phase === "work" ? "Foco" : "Pausa"}
      </div>

      {/* Timer display */}
      <div
        className={cn(
          "text-[5.5rem] font-extrabold tracking-[-0.05em] [font-variant-numeric:tabular-nums] leading-none transition-colors duration-300",
          isBlocked && "text-bad animate-pulse-opacity"
        )}
      >
        {fmt(timeLeft)}
      </div>

      {postureBlocked && (
        <div className="text-[0.85rem] text-bad text-center bg-bad/10 border border-bad/30 px-5 py-2.5 rounded-lg max-w-75">
          Endireite-se para continuar o Pomodoro.
        </div>
      )}

      {distractionBlocked && (
        <div className="text-[0.85rem] text-warn text-center bg-warn/8 border border-warn/30 px-5 py-2.5 rounded-lg max-w-75">
          {distractionLabel
            ? `${distractionLabel} — feche para continuar.`
            : "Feche as distrações para continuar."}
        </div>
      )}

      {!distractionBlocked &&
        isDistracted &&
        running &&
        phase === "work" &&
        config.focusMode !== "none" && (
          <div className="text-[0.8rem] text-warn bg-warn/8 border border-warn/25 px-4 py-2 rounded-lg text-center">
            {distractionLabel ? `${distractionLabel} pausado` : "Música pausada"}
          </div>
        )}

      <PostureIndicator posture={posture} score={score} />

      {/* Progress dots */}
      <div className="flex gap-2.5">
        {Array.from({ length: dotsTotal }).map((_, i) => (
          <span
            key={i}
            className={cn(
              "w-2.5 h-2.5 rounded-full transition-colors duration-300",
              i < dotsFilled ? "bg-accent" : "bg-border"
            )}
          />
        ))}
      </div>

      {/* Controls */}
      <div className="flex gap-4 mt-2">
        <button
          className="px-8 py-3 rounded-lg text-sm font-semibold border-0 cursor-pointer transition-colors duration-150 bg-accent hover:bg-accent-h text-white"
          onClick={handleStartPause}
        >
          {running ? "Pausar" : "Iniciar"}
        </button>
        <button
          className="px-6 py-3 rounded-lg text-sm font-semibold cursor-pointer transition-colors duration-150 bg-surface text-muted border border-border hover:bg-surface2"
          onClick={handleReset}
        >
          Resetar
        </button>
      </div>

      {/* Session stats */}
      <div className="flex justify-around w-full bg-surface2 border border-border rounded-xl px-4 py-3 mt-2">
        <div className="flex flex-col items-center gap-0.5">
          <span className="text-[1.375rem] font-bold [font-variant-numeric:tabular-nums]">
            {sessionPomodoros}
          </span>
          <span className="text-[0.625rem] text-muted text-center">Pomodoros</span>
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <span className="text-[1.375rem] font-bold [font-variant-numeric:tabular-nums]">
            {Math.round(sessionFocusSecs / 60)}m
          </span>
          <span className="text-[0.625rem] text-muted text-center">Foco</span>
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <span className="text-[1.375rem] font-bold [font-variant-numeric:tabular-nums]">
            {focusScore}%
          </span>
          <span className="text-[0.625rem] text-muted text-center">Score</span>
        </div>
      </div>
    </div>
  );
}
