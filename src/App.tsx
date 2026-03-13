import { useState } from "react";
import { useConfig } from "./hooks/useConfig";
import { useTimer } from "./hooks/useTimer";
import TimerView from "./views/TimerView";
import StatsView from "./views/StatsView";
import SettingsView from "./views/SettingsView";
import NavBar, { type ViewId } from "./components/NavBar";
import type { AppConfig } from "./types";

// Separated so that useTimer is only called once config is available,
// keeping all three views on conditional rendering (no CSS hidden needed).
function AppContent({
  config,
  saveConfig,
}: {
  config: AppConfig;
  saveConfig: (c: AppConfig) => Promise<void>;
}) {
  const [view, setView] = useState<ViewId>("timer");
  const timer = useTimer(config);

  return (
    <div className="h-screen flex flex-col">
      <div className="flex-1 overflow-y-auto p-3 flex justify-center">
        <div className="w-full max-w-md">
          {view === "timer"    && <TimerView timer={timer} config={config} />}
          {view === "stats"    && <StatsView />}
          {view === "settings" && <SettingsView config={config} onSave={saveConfig} />}
        </div>
      </div>
      <NavBar current={view} onChange={setView} />
    </div>
  );
}

export default function App() {
  const { config, saveConfig } = useConfig();

  if (!config) {
    return (
      <div className="h-screen flex items-center justify-center">
        <div className="w-full max-w-md mx-auto px-6">
          <div className="bg-surface border border-border rounded-2xl px-6 py-5 text-center text-muted text-sm">
            Carregando...
          </div>
        </div>
      </div>
    );
  }

  return <AppContent config={config} saveConfig={saveConfig} />;
}
