use serde::Serialize;
use std::collections::HashSet;
use std::process::Command;
use sysinfo::System;

// ---------------------------------------------------------------------------
// App lists per platform
// ---------------------------------------------------------------------------

/// macOS: bundle names + AppleScript pause command.
#[cfg(target_os = "macos")]
const MUSIC_APPS: &[(&str, &str)] = &[
    ("Spotify", "tell application \"Spotify\" to pause"),
    ("Music", "tell application \"Music\" to pause"),
    ("YouTube Music", "tell application \"YouTube Music\" to pause"),
];

/// Linux: executable names as reported by sysinfo (no extension).
#[cfg(target_os = "linux")]
const MUSIC_APPS_LINUX: &[&str] = &[
    "spotify",
    "vlc",
    "rhythmbox",
    "clementine",
    "youtube-music-desktop-app",
];

/// Windows: executable names as reported by sysinfo (includes .exe).
#[cfg(target_os = "windows")]
const MUSIC_APPS_WINDOWS: &[&str] = &[
    "Spotify.exe",
    "vlc.exe",
    "MusicBee.exe",
    "foobar2000.exe",
];

/// Apps blocked in hardcore mode (macOS names; extended per-platform below).
#[cfg(target_os = "macos")]
const BLOCKED_APPS: &[&str] = &[
    "Instagram", "Twitter", "TikTok", "Discord",
    "WhatsApp", "Telegram", "Netflix", "Twitch",
];

#[cfg(target_os = "linux")]
const BLOCKED_APPS: &[&str] = &[
    "instagram", "twitter", "tiktok", "discord",
    "whatsapp", "telegram", "netflix", "twitch",
];

#[cfg(target_os = "windows")]
const BLOCKED_APPS: &[&str] = &[
    "Instagram.exe", "Twitter.exe", "TikTok.exe", "Discord.exe",
    "WhatsApp.exe", "Telegram.exe", "Netflix.exe", "Twitch.exe",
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

// --- macOS ------------------------------------------------------------------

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

#[cfg(target_os = "macos")]
fn pause_music(running: &HashSet<String>) -> (Vec<String>, Vec<String>) {
    let mut detected = Vec::new();
    let mut paused = Vec::new();

    for (app, pause_script) in MUSIC_APPS {
        if !running.contains(*app) {
            continue;
        }
        if music_is_playing(app) {
            detected.push(app.to_string());
            let ok = Command::new("osascript")
                .args(["-e", *pause_script])
                .output()
                .map(|o| o.status.success())
                .unwrap_or(false);
            if ok {
                paused.push(app.to_string());
            }
        }
    }

    (detected, paused)
}

// --- Linux ------------------------------------------------------------------

/// Uses `playerctl --all-players pause` (MPRIS/D-Bus).
/// Falls back gracefully if playerctl is not installed.
#[cfg(target_os = "linux")]
fn pause_music(running: &HashSet<String>) -> (Vec<String>, Vec<String>) {
    let detected: Vec<String> = MUSIC_APPS_LINUX
        .iter()
        .filter(|&&app| running.contains(app))
        .map(|s| s.to_string())
        .collect();

    if detected.is_empty() {
        return (vec![], vec![]);
    }

    let ok = Command::new("playerctl")
        .args(["--all-players", "pause"])
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false);

    let paused = if ok { detected.clone() } else { vec![] };
    (detected, paused)
}

// --- Windows ----------------------------------------------------------------

/// Uses PowerShell + WinRT GlobalSystemMediaTransportControlsSessionManager.
/// Requires Windows 10 1903+ (no extra Rust crates needed).
#[cfg(target_os = "windows")]
fn pause_music(running: &HashSet<String>) -> (Vec<String>, Vec<String>) {
    let detected: Vec<String> = MUSIC_APPS_WINDOWS
        .iter()
        .filter(|&&app| running.contains(app))
        .map(|s| s.to_string())
        .collect();

    if detected.is_empty() {
        return (vec![], vec![]);
    }

    let script = r#"
        $null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
        $mgr = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync().GetAwaiter().GetResult()
        $session = $mgr.GetCurrentSession()
        if ($session -ne $null) { $null = $session.TryPauseAsync().GetAwaiter().GetResult() }
    "#;

    let ok = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false);

    let paused = if ok { detected.clone() } else { vec![] };
    (detected, paused)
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

    let (detected, paused) = pause_music(&running);
    result.music_detected = detected;
    result.music_paused = paused;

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

    #[test]
    fn focus_mode_none_returns_empty_result() {
        let result = check_and_pause_distractions("none".to_string());
        assert!(result.music_detected.is_empty());
        assert!(result.music_paused.is_empty());
        assert!(result.apps_detected.is_empty());
    }

    #[test]
    fn focus_mode_deep_focus_never_fills_apps_detected() {
        let result = check_and_pause_distractions("deepFocus".to_string());
        assert!(result.apps_detected.is_empty(),
            "apps_detected should stay empty outside hardcore mode");
    }

    #[test]
    fn distraction_result_default_is_all_empty() {
        let r = DistractionResult::default();
        assert!(r.music_detected.is_empty());
        assert!(r.music_paused.is_empty());
        assert!(r.apps_detected.is_empty());
    }

    #[test]
    fn blocked_apps_list_is_not_empty() {
        assert!(!BLOCKED_APPS.is_empty());
    }
}
