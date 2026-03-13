import { useEffect, useRef } from "react";

const VOLUME = 0.07;

export function useWhiteNoise(active: boolean): void {
  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);

  useEffect(() => {
    if (!active) {
      gainRef.current?.gain.setTargetAtTime(0, ctxRef.current?.currentTime ?? 0, 0.3);
      setTimeout(() => {
        sourceRef.current?.stop();
        sourceRef.current = null;
      }, 1000);
      return;
    }

    try {
      if (!ctxRef.current || ctxRef.current.state === "closed") {
        ctxRef.current = new AudioContext();
      }
      const ctx = ctxRef.current;
      if (ctx.state === "suspended") ctx.resume();

      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.setTargetAtTime(VOLUME, ctx.currentTime, 0.5);

      source.connect(gain);
      gain.connect(ctx.destination);
      source.start();

      sourceRef.current = source;
      gainRef.current = gain;
    } catch {}

    return () => {
      gainRef.current?.gain.setTargetAtTime(0, ctxRef.current?.currentTime ?? 0, 0.3);
      setTimeout(() => {
        sourceRef.current?.stop();
        sourceRef.current = null;
      }, 1000);
    };
  }, [active]);
}
