use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::path::PathBuf;
use std::process::{Child, Command};
use std::sync::{Arc, Mutex};
use sysinfo::System;
use tauri::{Emitter, Manager};

// ---------------------------------------------------------------------------
// Distraction control constants
// ---------------------------------------------------------------------------

/// Music apps that can be paused via AppleScript (name, osascript snippet).
const MUSIC_APPS: &[(&str, &str)] = &[
    ("Spotify", "tell application \"Spotify\" to pause"),
    ("Music", "tell application \"Music\" to pause"),
    ("YouTube Music", "tell application \"YouTube Music\" to pause"),
];

/// Apps blocked in hardcore mode (social media / entertainment).
const BLOCKED_APPS: &[&str] = &[
    "Instagram",
    "Twitter",
    "TikTok",
    "Discord",
    "WhatsApp",
    "Telegram",
    "Netflix",
    "Twitch",
];

// ---------------------------------------------------------------------------
// Data types
// ---------------------------------------------------------------------------

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub work_duration: u32,              // seconds
    pub break_duration: u32,             // seconds
    pub long_break_duration: u32,        // seconds
    pub pomodoros_until_long_break: u32,
    pub posture_threshold_good: f64,     // degrees
    pub posture_threshold_warning: f64,  // degrees
    pub hardcore_mode: bool,
    pub focus_mode: String,              // "none" | "deepFocus" | "videoAula" | "hardcore"
    pub notifications_enabled: bool,
    pub posture_check_interval: u32,     // seconds
}

impl AppConfig {
    fn defaults() -> Self {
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
            posture_check_interval: 2, // reduzido para melhor responsividade
        }
    }
}

/// One saved Pomodoro work session.
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub date: String,       // "YYYY-MM-DD"
    pub timestamp: i64,     // unix seconds
    pub pomodoros: u32,
    pub focus_secs: u32,
    pub good_secs: u32,
}

/// Result returned by the distraction check command.
#[derive(Serialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct DistractionResult {
    /// Music apps that were found running.
    pub music_detected: Vec<String>,
    /// Music apps that were successfully paused.
    pub music_paused: Vec<String>,
    /// Social/entertainment apps found running (hardcore mode only).
    pub apps_detected: Vec<String>,
}

/// Holds the AI service child process so it can be killed on exit.
struct AiServiceProcess(Mutex<Option<Child>>);

// ---------------------------------------------------------------------------
// Native timer state (runs in Rust, not throttled by WebView)
// ---------------------------------------------------------------------------

#[derive(Default)]
struct TimerInner {
    running: bool,
    time_left: u32, // seconds
}

struct TimerState(Arc<Mutex<TimerInner>>);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

fn data_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map_err(|e| e.to_string())
}

fn read_json<T: for<'de> Deserialize<'de>>(path: &PathBuf) -> Option<T> {
    let content = fs::read_to_string(path).ok()?;
    serde_json::from_str(&content).ok()
}

fn write_json<T: Serialize>(path: &PathBuf, value: &T) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let content = serde_json::to_string_pretty(value).map_err(|e| e.to_string())?;
    fs::write(path, content).map_err(|e| e.to_string())
}

/// Resolve the path to the ai-service directory relative to the app bundle or
/// the source tree (for development). Returns None if neither location exists.
fn ai_service_dir() -> Option<PathBuf> {
    // In development: project root / ai-service
    let dev_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .map(|p| p.join("ai-service"))?;

    if dev_path.exists() {
        return Some(dev_path);
    }

    // In production bundle: Resources/ai-service (macOS .app bundle)
    if let Ok(exe) = std::env::current_exe() {
        if let Some(macos_dir) = exe.parent() {
            let bundled = macos_dir
                .join("../Resources/ai-service");
            if bundled.exists() {
                return Some(bundled.canonicalize().ok()?);
            }
        }
    }

    None
}

/// Resolve the Python executable to use.
/// Prefers the venv inside ai-service/.venv, falls back to the system Python.
fn python_bin(service_dir: &PathBuf) -> Option<PathBuf> {
    // venv created by scripts/setup-ai-service.sh
    let venv_python = service_dir.join(".venv/bin/python");
    if venv_python.exists() {
        return Some(venv_python);
    }

    eprintln!(
        "[PosturePomodoro] .venv not found at {}. \
         Run: bash scripts/setup-ai-service.sh",
        service_dir.display()
    );

    // Fallback: system Python (dev convenience, not recommended for distribution)
    for name in &["python3", "python"] {
        if let Ok(output) = Command::new("which").arg(name).output() {
            if output.status.success() {
                let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
                return Some(PathBuf::from(path));
            }
        }
    }

    None
}

/// Start the Python AI service in the background.
/// Returns the child process handle, or None if Python is unavailable.
fn start_ai_service() -> Option<Child> {
    let service_dir = ai_service_dir()?;
    let python = python_bin(&service_dir)?;

    let child = Command::new(&python)
        .args([
            "-m", "uvicorn",
            "main:app",
            "--host", "127.0.0.1",
            "--port", "8000",
            "--log-level", "warning",
        ])
        .current_dir(&service_dir)
        .spawn();

    match child {
        Ok(c) => Some(c),
        Err(e) => {
            eprintln!("[PosturePomodoro] Failed to start AI service: {}", e);
            None
        }
    }
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

/// Returns the set of running process names using sysinfo (no subprocess needed).
fn running_processes() -> HashSet<String> {
    let mut sys = System::new();
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All, false);
    sys.processes()
        .values()
        .map(|p| p.name().to_string_lossy().into_owned())
        .collect()
}

/// Returns true if `app` is open AND its player state is "playing".
/// Uses a single osascript that guards against launching the app.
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

/// Check for distraction apps and pause music players via AppleScript.
/// `focus_mode` controls what is checked:
///   - "none"      → no-op
///   - "deepFocus" → pause music only
///   - "videoAula" → pause music only (YouTube allowed via browser)
///   - "hardcore"  → pause music + detect social/entertainment apps
#[tauri::command]
fn check_and_pause_distractions(focus_mode: String) -> DistractionResult {
    if focus_mode == "none" {
        return DistractionResult::default();
    }

    // Snapshot all running processes once (kernel API, no subprocess).
    let running = running_processes();
    let mut result = DistractionResult::default();

    // Check music apps — only act if the app is actually playing.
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

    // In hardcore mode also detect social / entertainment apps.
    if focus_mode == "hardcore" {
        for app in BLOCKED_APPS {
            if running.contains(*app) {
                result.apps_detected.push(app.to_string());
            }
        }
    }

    result
}

/// Query the AI service for the current posture status.
/// Passes the user-configured thresholds so classification is consistent.
#[tauri::command]
async fn check_posture(
    threshold_good: Option<f64>,
    threshold_warning: Option<f64>,
) -> Result<serde_json::Value, String> {
    let good = threshold_good.unwrap_or(80.0);
    let warning = threshold_warning.unwrap_or(60.0);

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(3))
        .build()
        .map_err(|e| e.to_string())?;

    client
        .get(format!(
            "http://127.0.0.1:8000/posture?threshold_good={}&threshold_warning={}",
            good, warning
        ))
        .send()
        .await
        .map_err(|e| format!("AI service unavailable: {}", e))?
        .json::<serde_json::Value>()
        .await
        .map_err(|e| e.to_string())
}

/// Returns whether the AI service is reachable.
#[tauri::command]
async fn ai_service_status() -> bool {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(2))
        .build()
        .unwrap();

    client
        .get("http://127.0.0.1:8000/health")
        .send()
        .await
        .map(|r| r.status().is_success())
        .unwrap_or(false)
}

/// Load config from disk; returns defaults if the file does not exist.
#[tauri::command]
async fn load_config(app: tauri::AppHandle) -> Result<AppConfig, String> {
    let path = data_dir(&app)?.join("config.json");
    Ok(read_json::<AppConfig>(&path).unwrap_or_else(AppConfig::defaults))
}

/// Persist config to disk.
#[tauri::command]
async fn save_config(app: tauri::AppHandle, config: AppConfig) -> Result<(), String> {
    let path = data_dir(&app)?.join("config.json");
    write_json(&path, &config)
}

/// Append a completed session to history.json (capped at 365 entries).
#[tauri::command]
async fn save_session(app: tauri::AppHandle, session: Session) -> Result<(), String> {
    let path = data_dir(&app)?.join("history.json");
    let mut history: Vec<Session> = read_json::<Vec<Session>>(&path).unwrap_or_default();
    history.push(session);
    if history.len() > 365 {
        let excess = history.len() - 365;
        history.drain(0..excess);
    }
    write_json(&path, &history)
}

/// Return the full session history.
#[tauri::command]
async fn load_history(app: tauri::AppHandle) -> Result<Vec<Session>, String> {
    let path = data_dir(&app)?.join("history.json");
    Ok(read_json::<Vec<Session>>(&path).unwrap_or_default())
}

// ---------------------------------------------------------------------------
// Native timer commands
// ---------------------------------------------------------------------------

/// Start (or restart) the timer with the given duration in seconds.
#[tauri::command]
fn timer_start(state: tauri::State<'_, TimerState>, duration: u32) {
    let mut inner = state.0.lock().unwrap();
    inner.time_left = duration;
    inner.running = true;
}

/// Pause the timer (keeps remaining time intact).
#[tauri::command]
fn timer_pause(state: tauri::State<'_, TimerState>) {
    state.0.lock().unwrap().running = false;
}

/// Resume the timer from where it was paused.
#[tauri::command]
fn timer_resume(state: tauri::State<'_, TimerState>) {
    state.0.lock().unwrap().running = true;
}

/// Stop the timer and clear remaining time.
#[tauri::command]
fn timer_reset(state: tauri::State<'_, TimerState>) {
    let mut inner = state.0.lock().unwrap();
    inner.running = false;
    inner.time_left = 0;
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            let child = start_ai_service();
            app.manage(AiServiceProcess(Mutex::new(child)));

            // Spawn native timer — ticks every second from Rust, unaffected by
            // WebView throttling when the window is in the background.
            let timer_arc = Arc::new(Mutex::new(TimerInner::default()));
            app.manage(TimerState(Arc::clone(&timer_arc)));
            let app_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                loop {
                    tokio::time::sleep(std::time::Duration::from_secs(1)).await;
                    let time_left_opt = {
                        let mut inner = timer_arc.lock().unwrap();
                        if inner.running && inner.time_left > 0 {
                            inner.time_left -= 1;
                            if inner.time_left == 0 {
                                inner.running = false;
                            }
                            Some(inner.time_left)
                        } else {
                            None
                        }
                    };
                    if let Some(t) = time_left_opt {
                        let _ = app_handle.emit("timer-tick", t);
                    }
                }
            });

            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Destroyed = event {
                // Kill the AI service when the main window closes
                if let Some(state) = window.try_state::<AiServiceProcess>() {
                    if let Ok(mut guard) = state.0.lock() {
                        if let Some(child) = guard.as_mut() {
                            let _ = child.kill();
                        }
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            check_posture,
            ai_service_status,
            check_and_pause_distractions,
            load_config,
            save_config,
            save_session,
            load_history,
            timer_start,
            timer_pause,
            timer_resume,
            timer_reset,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
