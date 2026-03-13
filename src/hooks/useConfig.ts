import { useState, useEffect } from "react";
import type { AppConfig } from "@/types";
import { api } from "@/types";

export function useConfig(): {
  config: AppConfig | null;
  saveConfig: (config: AppConfig) => Promise<void>;
} {
  const [config, setConfig] = useState<AppConfig | null>(null);

  useEffect(() => {
    api.loadConfig().then(setConfig).catch(console.error);
  }, []);

  const saveConfig = async (newConfig: AppConfig) => {
    setConfig(newConfig);
    await api.saveConfig(newConfig);
  };

  return { config, saveConfig };
}
