import { useState, useEffect, useRef, useCallback } from "react";
import type { AppConfig, PostureStatus } from "@/types";
import { api } from "@/types";

const WS_URL = "ws://127.0.0.1:8000/ws/posture";
const FALLBACK_INTERVAL_MS = 2000;
const WS_RECONNECT_MS = 3000;
const SCORE_WINDOW = 5;

function scoreToPosture(score: number, thresholdGood: number, thresholdWarning: number): PostureStatus {
  if (score >= thresholdGood) return "good";
  if (score >= thresholdWarning) return "warning";
  return "bad";
}

export function usePosture(
  config: AppConfig,
  active: boolean
): { posture: PostureStatus; score: number } {
  const [posture, setPosture] = useState<PostureStatus>("unknown");
  const [score, setScore] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const fallbackRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRef = useRef(active);
  const configRef = useRef(config);
  const scoreBufferRef = useRef<number[]>([]);

  activeRef.current = active;
  configRef.current = config;

  const applyResult = useCallback((data: { posture?: PostureStatus; score?: number }) => {
    if (data.score === undefined && data.posture === undefined) return;

    const rawScore = data.score ?? 0;
    const buf = scoreBufferRef.current;
    buf.push(rawScore);
    if (buf.length > SCORE_WINDOW) buf.shift();

    const smoothed = buf.reduce((a, b) => a + b, 0) / buf.length;
    const cfg = configRef.current;
    const smoothedPosture = scoreToPosture(smoothed, cfg.postureThresholdGood, cfg.postureThresholdWarning);

    setScore(Math.round(smoothed));
    setPosture(smoothedPosture);
  }, []);

  const startFallback = useCallback(() => {
    if (fallbackRef.current) return;
    fallbackRef.current = setInterval(async () => {
      if (!activeRef.current) return;
      try {
        const cfg = configRef.current;
        const res = await api.checkPosture(
          cfg.postureThresholdGood,
          cfg.postureThresholdWarning
        );
        applyResult(res);
      } catch {
        setPosture("unknown");
      }
    }, FALLBACK_INTERVAL_MS);
  }, [applyResult]);

  const stopFallback = useCallback(() => {
    if (fallbackRef.current) {
      clearInterval(fallbackRef.current);
      fallbackRef.current = null;
    }
  }, []);

  const connect = useCallback(() => {
    if (wsRef.current) return;

    const cfg = configRef.current;
    const url = `${WS_URL}?threshold_good=${cfg.postureThresholdGood}&threshold_warning=${cfg.postureThresholdWarning}`;
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => stopFallback();

    ws.onmessage = (evt) => {
      try {
        applyResult(JSON.parse(evt.data) as { posture?: PostureStatus; score?: number });
      } catch {}
    };

    ws.onerror = () => startFallback();

    ws.onclose = () => {
      wsRef.current = null;
      startFallback();
      if (activeRef.current) {
        reconnectRef.current = setTimeout(() => {
          reconnectRef.current = null;
          connect();
        }, WS_RECONNECT_MS);
      }
    };
  }, [applyResult, startFallback, stopFallback]);

  const disconnect = useCallback(() => {
    if (reconnectRef.current) {
      clearTimeout(reconnectRef.current);
      reconnectRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    stopFallback();
    scoreBufferRef.current = [];
    setPosture("unknown");
    setScore(0);
  }, [stopFallback]);

  useEffect(() => {
    if (active) {
      connect();
    } else {
      disconnect();
    }
    return disconnect;
  }, [active, connect, disconnect]);

  return { posture, score };
}
