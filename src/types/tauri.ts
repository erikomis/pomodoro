import { invoke } from "@tauri-apps/api/core";
import type { AppConfig } from "./config";
import type { Session } from "./session";
import type { DistractionResult, PostureResult } from "./posture";

export const api = {
  loadConfig: () => invoke<AppConfig>("load_config"),
  saveConfig: (config: AppConfig) => invoke<void>("save_config", { config }),
  saveSession: (session: Session) => invoke<void>("save_session", { session }),
  loadHistory: () => invoke<Session[]>("load_history"),
  checkPosture: (thresholdGood: number, thresholdWarning: number) =>
    invoke<PostureResult>("check_posture", { thresholdGood, thresholdWarning }),
  checkAndPauseDistractions: (focusMode: string) =>
    invoke<DistractionResult>("check_and_pause_distractions", { focusMode }),
  timerStart: (duration: number) => invoke<void>("timer_start", { duration }),
  timerPause: () => invoke<void>("timer_pause"),
  timerResume: () => invoke<void>("timer_resume"),
  timerReset: () => invoke<void>("timer_reset"),
};
