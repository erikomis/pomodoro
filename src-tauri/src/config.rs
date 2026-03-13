use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::Manager;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub work_duration: u32,
    pub break_duration: u32,
    pub long_break_duration: u32,
    pub pomodoros_until_long_break: u32,
    pub posture_threshold_good: f64,
    pub posture_threshold_warning: f64,
    pub hardcore_mode: bool,
    pub focus_mode: String, // "none" | "deepFocus" | "videoAula" | "hardcore"
    pub notifications_enabled: bool,
    pub posture_check_interval: u32,
    #[serde(default)]
    pub white_noise_enabled: bool,
}

impl AppConfig {
    pub fn defaults() -> Self {
        Self {
            work_duration: 25 * 60,
            break_duration: 5 * 60,
            long_break_duration: 15 * 60,
            pomodoros_until_long_break: 4,
            posture_threshold_good: 80.0,
            posture_threshold_warning: 60.0,
            hardcore_mode: true,
            focus_mode: "hardcore".to_string(),
            notifications_enabled: true,
            posture_check_interval: 2,
            white_noise_enabled: false,
        }
    }
}

// ---------------------------------------------------------------------------
// Persistence helpers
// ---------------------------------------------------------------------------

pub fn read_json<T: for<'de> Deserialize<'de>>(path: &PathBuf) -> Option<T> {
    let content = fs::read_to_string(path).ok()?;
    serde_json::from_str(&content).ok()
}

pub fn write_json<T: Serialize>(path: &PathBuf, value: &T) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let content = serde_json::to_string_pretty(value).map_err(|e| e.to_string())?;
    fs::write(path, content).map_err(|e| e.to_string())
}

pub fn data_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map_err(|e| e.to_string())
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_work_duration() {
        assert_eq!(AppConfig::defaults().work_duration, 25 * 60);
    }

    #[test]
    fn defaults_break_duration() {
        assert_eq!(AppConfig::defaults().break_duration, 5 * 60);
    }

    #[test]
    fn defaults_long_break_duration() {
        assert_eq!(AppConfig::defaults().long_break_duration, 15 * 60);
    }

    #[test]
    fn defaults_pomodoros_until_long_break() {
        assert_eq!(AppConfig::defaults().pomodoros_until_long_break, 4);
    }

    #[test]
    fn defaults_notifications_enabled() {
        assert!(AppConfig::defaults().notifications_enabled);
    }

    #[test]
    fn read_json_missing_file_returns_none() {
        let path = PathBuf::from("/tmp/pomodoro_test_nonexistent_abc123.json");
        let _ = std::fs::remove_file(&path);
        let result: Option<AppConfig> = read_json(&path);
        assert!(result.is_none());
    }

    #[test]
    fn read_json_invalid_content_returns_none() {
        let path = std::env::temp_dir().join("pomodoro_test_invalid.json");
        std::fs::write(&path, b"not valid json at all!!!").unwrap();
        let result: Option<AppConfig> = read_json(&path);
        assert!(result.is_none());
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn write_read_roundtrip() {
        let path = std::env::temp_dir().join("pomodoro_test_config_roundtrip.json");
        let cfg = AppConfig::defaults();
        write_json(&path, &cfg).expect("write failed");
        let loaded: AppConfig = read_json(&path).expect("read failed");
        assert_eq!(loaded.work_duration, cfg.work_duration);
        assert_eq!(loaded.break_duration, cfg.break_duration);
        assert_eq!(loaded.long_break_duration, cfg.long_break_duration);
        assert_eq!(loaded.pomodoros_until_long_break, cfg.pomodoros_until_long_break);
        assert_eq!(loaded.notifications_enabled, cfg.notifications_enabled);
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn write_json_creates_parent_dirs() {
        let path = std::env::temp_dir().join("pomodoro_test_subdir_xyz/config.json");
        let cfg = AppConfig::defaults();
        write_json(&path, &cfg).expect("write with nested dir failed");
        assert!(path.exists());
        let _ = std::fs::remove_dir_all(path.parent().unwrap());
    }
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

#[tauri::command]
pub async fn load_config(app: tauri::AppHandle) -> Result<AppConfig, String> {
    let path = data_dir(&app)?.join("config.json");
    Ok(read_json::<AppConfig>(&path).unwrap_or_else(AppConfig::defaults))
}

#[tauri::command]
pub async fn save_config(app: tauri::AppHandle, config: AppConfig) -> Result<(), String> {
    let path = data_dir(&app)?.join("config.json");
    write_json(&path, &config)
}
