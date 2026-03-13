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
