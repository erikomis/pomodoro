import { useState, useEffect, useRef, useCallback } from "react";
import type { AppConfig, PostureStatus } from "@/types";
import { api } from "@/types";

const WS_URL = "ws://127.0.0.1:8000/ws/posture";
const FALLBACK_INTERVAL_MS = 2000;
const WS_RECONNECT_MS = 3000;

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

  activeRef.current = active;
  configRef.current = config;

  const applyResult = useCallback((data: { posture?: PostureStatus; score?: number }) => {
    setPosture(data.posture ?? "unknown");
    setScore(data.score ?? 0);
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
