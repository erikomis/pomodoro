import type { FocusMode } from "@/types";
import { cn } from "@/lib/cn";

interface Props {
  value: FocusMode;
  onChange: (mode: FocusMode) => void;
}

const MODES: { value: FocusMode; label: string; description: string }[] = [
  { value: "none",      label: "Desativado", description: "Sem controle de distrações." },
  { value: "deepFocus", label: "Deep Focus", description: "Pausa Spotify, Apple Music e YouTube Music automaticamente." },
  { value: "videoAula", label: "Video Aula", description: "Pausa música; YouTube e plataformas de aula são permitidos." },
  { value: "hardcore",  label: "Hardcore",   description: "Pausa música e bloqueia apps de redes sociais. Timer congela até fechar distrações." },
];

export default function FocusModeSelector({ value, onChange }: Props) {
  return (
    <div className="flex flex-col gap-2">
      {MODES.map((mode) => (
        <button
          key={mode.value}
          className={cn(
            "flex flex-col items-start gap-[0.2rem] px-[0.875rem] py-[0.625rem] border-[1.5px] rounded-lg cursor-pointer text-left transition-[border-color,background] duration-150 w-full",
            value === mode.value
              ? "border-accent bg-accent/10"
              : "bg-bg border-border hover:border-[#4f5b7a] hover:bg-surface2"
          )}
          onClick={() => onChange(mode.value)}
        >
          <span className={cn("text-sm font-semibold", value === mode.value ? "text-[#a5b4fc]" : "text-text")}>
            {mode.label}
          </span>
          <span className="text-xs text-muted leading-snug">{mode.description}</span>
        </button>
      ))}
    </div>
  );
}
