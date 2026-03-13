export type FocusMode = "none" | "deepFocus" | "videoAula" | "hardcore";

export interface AppConfig {
  workDuration: number;
  breakDuration: number;
  longBreakDuration: number;
  pomodorosUntilLongBreak: number;
  postureThresholdGood: number;
  postureThresholdWarning: number;
  hardcoreMode: boolean;
  focusMode: FocusMode;
  notificationsEnabled: boolean;
  postureCheckInterval: number;
  whiteNoiseEnabled: boolean;
}
