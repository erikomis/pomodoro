import { useState, useEffect, useRef, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";

const WS_URL = "ws://127.0.0.1:8000/ws/posture";
const FALLBACK_INTERVAL_MS = 2000;
const WS_RECONNECT_MS = 3000;

/**
 * Connects to the AI service WebSocket and exposes the latest posture state.
 * Falls back to HTTP polling if WebSocket is unavailable.
 *
 * @param {object} config  - AppConfig (needs postureThresholdGood/Warning)
 * @param {boolean} active - Only polls/connects when true
 * @returns {{ posture: string, angle: number }}
 */
export function usePosture(config, active) {
  const [posture, setPosture] = useState("unknown");
  const [score, setScore] = useState(0);

  const wsRef = useRef(null);
  const fallbackRef = useRef(null);
  const reconnectRef = useRef(null);
  const activeRef = useRef(active);
  const configRef = useRef(config);

  activeRef.current = active;
  configRef.current = config;

  const applyResult = useCallback((data) => {
    setPosture(data.posture ?? "unknown");
    setScore(data.score ?? 0);
  }, []);

  // HTTP fallback
  const startFallback = useCallback(() => {
    if (fallbackRef.current) return;
    fallbackRef.current = setInterval(async () => {
      if (!activeRef.current) return;
      try {
        const cfg = configRef.current;
        const res = await invoke("check_posture", {
          thresholdGood: cfg.postureThresholdGood,
          thresholdWarning: cfg.postureThresholdWarning,
        });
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

  // WebSocket connection
  const connect = useCallback(() => {
    if (wsRef.current) return;

    const cfg = configRef.current;
    const url = `${WS_URL}?threshold_good=${cfg.postureThresholdGood}&threshold_warning=${cfg.postureThresholdWarning}`;
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      stopFallback(); // WS is live, no need for polling
    };

    ws.onmessage = (evt) => {
      try {
        applyResult(JSON.parse(evt.data));
      } catch {}
    };

    ws.onerror = () => {
      startFallback(); // WS failed, use HTTP polling
    };

    ws.onclose = () => {
      wsRef.current = null;
      startFallback();
      // Try to reconnect after a delay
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
      wsRef.current.onclose = null; // prevent reconnect loop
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
