import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import TimerView from "./views/TimerView";
import StatsView from "./views/StatsView";
import SettingsView from "./views/SettingsView";
import NavBar from "./components/NavBar";

export default function App() {
  const [view, setView] = useState("timer"); // "timer" | "stats" | "settings"
  const [config, setConfig] = useState(null);

  useEffect(() => {
    invoke("load_config").then(setConfig).catch(console.error);
  }, []);

  const handleSaveConfig = async (newConfig) => {
    setConfig(newConfig);
    await invoke("save_config", { config: newConfig });
  };

  if (!config) {
    return <div className="loading">Carregando...</div>;
  }

  return (
    <div className="app-shell">
      <div className="view-container">
        {view === "timer" && <TimerView config={config} />}
        {view === "stats" && <StatsView />}
        {view === "settings" && (
          <SettingsView config={config} onSave={handleSaveConfig} />
        )}
      </div>
      <NavBar current={view} onChange={setView} />
    </div>
  );
}
