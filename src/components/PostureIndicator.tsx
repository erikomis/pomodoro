import type { PostureStatus } from "@/types";

interface Props {
  posture: PostureStatus;
  score: number;
}

const INFO: Record<PostureStatus, { color: string; label: string; symbol: string }> = {
  good:    { color: "#4ade80", label: "Postura correta",      symbol: "✓" },
  warning: { color: "#facc15", label: "Atenção à postura",    symbol: "!" },
  bad:     { color: "#f87171", label: "Postura incorreta",    symbol: "✗" },
  unknown: { color: "#64748b", label: "Aguardando câmera...", symbol: "?" },
};

export default function PostureIndicator({ posture, score }: Props) {
  const { color, label, symbol } = INFO[posture] ?? INFO.unknown;

  return (
    <div
      className="flex items-center gap-2 text-sm font-medium transition-colors duration-300"
      style={{ color }}
    >
      <span
        className="w-[22px] h-[22px] rounded-full border-[1.5px] flex items-center justify-center text-[0.65rem] font-extrabold shrink-0"
        style={{ borderColor: color, background: color + "18" }}
      >
        {symbol}
      </span>
      <span>{label}</span>
      {score > 0 && (
        <span className="text-xs opacity-55 ml-0.5">{score}/100</span>
      )}
    </div>
  );
}
