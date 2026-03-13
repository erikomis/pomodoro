use serde::Serialize;
use std::collections::HashSet;
use sysinfo::System;

#[cfg(target_os = "macos")]
use std::process::Command;

/// Music apps that can be paused via AppleScript (macOS only).
#[cfg(target_os = "macos")]
const MUSIC_APPS: &[(&str, &str)] = &[
    ("Spotify", "tell application \"Spotify\" to pause"),
    ("Music", "tell application \"Music\" to pause"),
    ("YouTube Music", "tell application \"YouTube Music\" to pause"),
];

/// Apps blocked in hardcore mode.
const BLOCKED_APPS: &[&str] = &[
    "Instagram", "Twitter", "TikTok", "Discord",
    "WhatsApp", "Telegram", "Netflix", "Twitch",
];

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

#[derive(Serialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct DistractionResult {
    pub music_detected: Vec<String>,
    pub music_paused: Vec<String>,
    pub apps_detected: Vec<String>,
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

fn running_processes() -> HashSet<String> {
    let mut sys = System::new();
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All, false);
    sys.processes()
        .values()
        .map(|p| p.name().to_string_lossy().into_owned())
        .collect()
}

#[cfg(target_os = "macos")]
fn music_is_playing(app: &str) -> bool {
    let script = format!(
        "if application \"{app}\" is running then\n\
             tell application \"{app}\" to get player state\n\
         end if"
    );
    Command::new("osascript")
        .args(["-e", &script])
        .output()
        .map(|o| String::from_utf8_lossy(&o.stdout).trim() == "playing")
        .unwrap_or(false)
}

// ---------------------------------------------------------------------------
// Command
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn check_and_pause_distractions(focus_mode: String) -> DistractionResult {
    if focus_mode == "none" {
        return DistractionResult::default();
    }

    let running = running_processes();
    let mut result = DistractionResult::default();

    // Music pausing via AppleScript is macOS-only.
    #[cfg(target_os = "macos")]
    for (app, pause_script) in MUSIC_APPS {
        if !running.contains(*app) {
            continue;
        }
        if music_is_playing(app) {
            result.music_detected.push(app.to_string());
            let paused = Command::new("osascript")
                .args(["-e", *pause_script])
                .output()
                .map(|o| o.status.success())
                .unwrap_or(false);
            if paused {
                result.music_paused.push(app.to_string());
            }
        }
    }

    if focus_mode == "hardcore" {
        for app in BLOCKED_APPS {
            if running.contains(*app) {
                result.apps_detected.push(app.to_string());
            }
        }
    }

    result
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    /// Integration test: calls the real command function with focus_mode="none".
    /// The early-return path touches no OS APIs, so it is safe and deterministic.
    #[test]
    fn focus_mode_none_returns_empty_result() {
        let result = check_and_pause_distractions("none".to_string());
        assert!(result.music_detected.is_empty());
        assert!(result.music_paused.is_empty());
        assert!(result.apps_detected.is_empty());
    }

    /// "deepFocus" is not "none" and not "hardcore" — music check runs but
    /// apps_detected stays empty (no blocked-app scan in this mode).
    #[test]
    fn focus_mode_deep_focus_never_fills_apps_detected() {
        // This calls running_processes() for real, which is safe (read-only).
        let result = check_and_pause_distractions("deepFocus".to_string());
        assert!(result.apps_detected.is_empty(),
            "apps_detected should stay empty outside hardcore mode");
    }

    /// DistractionResult::default() must have all vecs empty.
    #[test]
    fn distraction_result_default_is_all_empty() {
        let r = DistractionResult::default();
        assert!(r.music_detected.is_empty());
        assert!(r.music_paused.is_empty());
        assert!(r.apps_detected.is_empty());
    }

    /// BLOCKED_APPS list must not be empty (regression guard).
    #[test]
    fn blocked_apps_list_is_not_empty() {
        assert!(!BLOCKED_APPS.is_empty());
    }
}
