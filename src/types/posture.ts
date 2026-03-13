export type PostureStatus = "good" | "warning" | "bad" | "unknown";

export interface PostureResult {
  posture: PostureStatus;
  score: number;
}

export interface DistractionResult {
  musicDetected: string[];
  musicPaused: string[];
  appsDetected: string[];
}
