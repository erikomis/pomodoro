import { useState } from "react";
import type { AppConfig } from "@/types";
import Toggle from "@/components/settings/Toggle";
import NumberInput from "@/components/settings/NumberInput";
import SettingRow from "@/components/settings/SettingRow";
import FocusModeSelector from "@/components/settings/FocusModeSelector";

interface Props {
  config: AppConfig;
  onSave: (config: AppConfig) => Promise<void>;
}

export default function SettingsView({ config, onSave }: Props) {
  const [local, setLocal] = useState<AppConfig>({ ...config });
  const [saved, setSaved] = useState(false);

  const set = <K extends keyof AppConfig>(key: K, value: AppConfig[K]) =>
    setLocal((c) => ({ ...c, [key]: value }));

  const handleSave = async () => {
    await onSave(local);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="flex flex-col gap-3 p-2">
      <h2 className="text-base font-bold">Configurações</h2>

      {/* Timer */}
      <div className="bg-surface border border-border rounded-2xl p-4 flex flex-col gap-3">
        <h3 className="text-xs font-bold uppercase tracking-widest text-muted mb-1">Timer</h3>

        <SettingRow label="Foco (min)">
          <NumberInput value={local.workDuration / 60} min={1} max={90}
            onChange={(v) => set("workDuration", v * 60)} />
        </SettingRow>

        <SettingRow label="Pausa curta (min)">
          <NumberInput value={local.breakDuration / 60} min={1} max={30}
            onChange={(v) => set("breakDuration", v * 60)} />
        </SettingRow>

        <SettingRow label="Pausa longa (min)">
          <NumberInput value={local.longBreakDuration / 60} min={5} max={60}
            onChange={(v) => set("longBreakDuration", v * 60)} />
        </SettingRow>

        <SettingRow label="Pomodoros até pausa longa">
          <NumberInput value={local.pomodorosUntilLongBreak} min={1} max={10}
            onChange={(v) => set("pomodorosUntilLongBreak", v)} />
        </SettingRow>
      </div>

      {/* Posture */}
      <div className="bg-surface border border-border rounded-2xl p-4 flex flex-col gap-3">
        <h3 className="text-xs font-bold uppercase tracking-widest text-muted mb-1">Postura</h3>

        <SettingRow label="Score mínimo — boa postura (0-100)">
          <NumberInput value={local.postureThresholdGood} min={50} max={100}
            onChange={(v) => set("postureThresholdGood", v)} />
        </SettingRow>

        <SettingRow label="Score mínimo — alerta (0-100)">
          <NumberInput value={local.postureThresholdWarning} min={20} max={99}
            onChange={(v) => set("postureThresholdWarning", v)} />
        </SettingRow>

        <SettingRow label="Intervalo de verificação (s)">
          <NumberInput value={local.postureCheckInterval} min={1} max={30}
            onChange={(v) => set("postureCheckInterval", v)} />
        </SettingRow>

        <p className="mt-2 text-sm text-[#64748b] leading-relaxed">
          A câmera é processada localmente em tempo real. Nenhuma imagem é
          armazenada ou transmitida para servidores externos.
        </p>
      </div>

      {/* Distraction control */}
      <div className="bg-surface border border-border rounded-2xl p-4 flex flex-col gap-3">
        <h3 className="text-xs font-bold uppercase tracking-widest text-muted mb-1">Controle de Distrações</h3>
        <FocusModeSelector value={local.focusMode ?? "none"} onChange={(v) => set("focusMode", v)} />
      </div>

      {/* Behaviour */}
      <div className="bg-surface border border-border rounded-2xl p-4 flex flex-col gap-3">
        <h3 className="text-xs font-bold uppercase tracking-widest text-muted mb-1">Comportamento</h3>

        <SettingRow label="Postura trava o timer">
          <Toggle checked={local.hardcoreMode} onChange={(v) => set("hardcoreMode", v)} />
        </SettingRow>

        <SettingRow label="Notificações do sistema">
          <Toggle checked={local.notificationsEnabled} onChange={(v) => set("notificationsEnabled", v)} />
        </SettingRow>

        <SettingRow label="Ruído branco durante o foco">
          <Toggle checked={local.whiteNoiseEnabled} onChange={(v) => set("whiteNoiseEnabled", v)} />
        </SettingRow>
      </div>

      <button
        className="w-full py-2.5 text-sm rounded-lg font-semibold bg-accent hover:bg-accent-h text-white border-0 cursor-pointer transition-colors duration-150 mt-1"
        onClick={handleSave}
      >
        {saved ? "Salvo!" : "Salvar configurações"}
      </button>
    </div>
  );
}
