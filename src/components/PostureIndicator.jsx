const INFO = {
  good:    { color: "#4ade80", label: "Postura correta",          symbol: "✓" },
  warning: { color: "#facc15", label: "Atenção à postura",        symbol: "!" },
  bad:     { color: "#f87171", label: "Postura incorreta",        symbol: "✗" },
  unknown: { color: "#64748b", label: "Aguardando câmera...",     symbol: "?" },
};

export default function PostureIndicator({ posture, score }) {
  const { color, label, symbol } = INFO[posture] ?? INFO.unknown;

  return (
    <div className="posture-indicator" style={{ color }}>
      <span
        className="posture-symbol"
        style={{ borderColor: color, background: color + "18" }}
      >
        {symbol}
      </span>
      <span className="posture-label">{label}</span>
      {score > 0 && <span className="posture-angle">{score}/100</span>}
    </div>
  );
}
