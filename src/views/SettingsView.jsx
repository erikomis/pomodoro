import { useState } from "react";

const FOCUS_MODES = [
  {
    value: "none",
    label: "Desativado",
    description: "Sem controle de distrações.",
  },
  {
    value: "deepFocus",
    label: "Deep Focus",
    description: "Pausa Spotify, Apple Music e YouTube Music automaticamente.",
  },
  {
    value: "videoAula",
    label: "Video Aula",
    description: "Pausa música; YouTube e plataformas de aula são permitidos.",
  },
  {
    value: "hardcore",
    label: "Hardcore",
    description:
      "Pausa música e bloqueia apps de redes sociais. Timer congela até fechar distrações.",
  },
];

export default function SettingsView({ config, onSave }) {
  const [local, setLocal] = useState({ ...config });
  const [saved, setSaved] = useState(false);

  const set = (key, value) => setLocal((c) => ({ ...c, [key]: value }));

  const handleSave = async () => {
    await onSave(local);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="settings-view">
      <h2>Configurações</h2>

      {/* Timer */}
      <div className="settings-group">
        <h3>Timer</h3>

        <SettingRow label="Foco (min)">
          <NumberInput
            value={local.workDuration / 60}
            min={1}
            max={90}
            onChange={(v) => set("workDuration", v * 60)}
          />
        </SettingRow>

        <SettingRow label="Pausa curta (min)">
          <NumberInput
            value={local.breakDuration / 60}
            min={1}
            max={30}
            onChange={(v) => set("breakDuration", v * 60)}
          />
        </SettingRow>

        <SettingRow label="Pausa longa (min)">
          <NumberInput
            value={local.longBreakDuration / 60}
            min={5}
            max={60}
            onChange={(v) => set("longBreakDuration", v * 60)}
          />
        </SettingRow>

        <SettingRow label="Pomodoros até pausa longa">
          <NumberInput
            value={local.pomodorosUntilLongBreak}
            min={1}
            max={10}
            onChange={(v) => set("pomodorosUntilLongBreak", v)}
          />
        </SettingRow>
      </div>

      {/* Posture */}
      <div className="settings-group">
        <h3>Postura</h3>

        <SettingRow label="Score mínimo — boa postura (0-100)">
          <NumberInput
            value={local.postureThresholdGood}
            min={50}
            max={100}
            onChange={(v) => set("postureThresholdGood", v)}
          />
        </SettingRow>

        <SettingRow label="Score mínimo — alerta (0-100)">
          <NumberInput
            value={local.postureThresholdWarning}
            min={20}
            max={99}
            onChange={(v) => set("postureThresholdWarning", v)}
          />
        </SettingRow>

        <SettingRow label="Intervalo de verificação (s)">
          <NumberInput
            value={local.postureCheckInterval}
            min={1}
            max={30}
            onChange={(v) => set("postureCheckInterval", v)}
          />
        </SettingRow>

        <p className="privacy-note">
          A câmera é processada localmente em tempo real. Nenhuma imagem é
          armazenada ou transmitida para servidores externos.
        </p>
      </div>

      {/* Distraction control */}
      <div className="settings-group">
        <h3>Controle de Distrações</h3>
        <FocusModeSelector
          value={local.focusMode ?? "none"}
          onChange={(v) => set("focusMode", v)}
        />
      </div>

      {/* Behaviour */}
      <div className="settings-group">
        <h3>Comportamento</h3>

        <SettingRow label="Postura trava o timer">
          <Toggle
            checked={local.hardcoreMode}
            onChange={(v) => set("hardcoreMode", v)}
          />
        </SettingRow>

        <SettingRow label="Notificações do sistema">
          <Toggle
            checked={local.notificationsEnabled}
            onChange={(v) => set("notificationsEnabled", v)}
          />
        </SettingRow>
      </div>

      <button className="btn primary save-btn" onClick={handleSave}>
        {saved ? "Salvo!" : "Salvar configurações"}
      </button>
    </div>
  );
}

function FocusModeSelector({ value, onChange }) {
  return (
    <div className="focus-mode-selector">
      {FOCUS_MODES.map((mode) => (
        <button
          key={mode.value}
          className={`focus-mode-option ${value === mode.value ? "selected" : ""}`}
          onClick={() => onChange(mode.value)}
        >
          <span className="focus-mode-label">{mode.label}</span>
          <span className="focus-mode-desc">{mode.description}</span>
        </button>
      ))}
    </div>
  );
}

function SettingRow({ label, children }) {
  return (
    <div className="setting-row">
      <span className="setting-label">{label}</span>
      {children}
    </div>
  );
}

function NumberInput({ value, min, max, onChange }) {
  return (
    <input
      type="number"
      className="setting-input"
      value={value}
      min={min}
      max={max}
      onChange={(e) => {
        const v = Number(e.target.value);
        if (v >= min && v <= max) onChange(v);
      }}
    />
  );
}

function Toggle({ checked, onChange }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      className={`toggle-btn ${checked ? "on" : "off"}`}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle-thumb" />
    </button>
  );
}
