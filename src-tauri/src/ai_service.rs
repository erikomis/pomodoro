use std::path::PathBuf;
use std::process::{Child, Command};
use std::sync::Mutex;

// ---------------------------------------------------------------------------
// AI service process lifecycle
// ---------------------------------------------------------------------------

pub struct AiServiceProcess(pub Mutex<Option<Child>>);

fn ai_service_dir() -> Option<PathBuf> {
    let dev_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .map(|p| p.join("ai-service"))?;

    if dev_path.exists() {
        return Some(dev_path);
    }

    if let Ok(exe) = std::env::current_exe() {
        if let Some(exe_dir) = exe.parent() {
            // macOS: <exe>/../Resources/ai-service
            #[cfg(target_os = "macos")]
            let bundled = exe_dir.join("../Resources/ai-service");
            // Windows/Linux: resources are placed next to the executable
            #[cfg(not(target_os = "macos"))]
            let bundled = exe_dir.join("../resources/ai-service");

            if bundled.exists() {
                return Some(bundled.canonicalize().ok()?);
            }
        }
    }

    None
}

fn python_bin(service_dir: &PathBuf) -> Option<PathBuf> {
    // On Windows the venv Python lives under Scripts\; on Unix under bin/
    #[cfg(target_os = "windows")]
    let venv_python = service_dir.join(".venv/Scripts/python.exe");
    #[cfg(not(target_os = "windows"))]
    let venv_python = service_dir.join(".venv/bin/python");

    if venv_python.exists() {
        return Some(venv_python);
    }

    eprintln!(
        "[PosturePomodoro] .venv not found at {}. Run: bash scripts/setup-ai-service.sh",
        service_dir.display()
    );

    // `where` on Windows, `which` on Unix
    #[cfg(target_os = "windows")]
    let which_cmd = "where";
    #[cfg(not(target_os = "windows"))]
    let which_cmd = "which";

    for name in &["python3", "python"] {
        if let Ok(output) = Command::new(which_cmd).arg(name).output() {
            if output.status.success() {
                // `where` can return multiple lines; take the first
                let path = String::from_utf8_lossy(&output.stdout)
                    .lines()
                    .next()
                    .unwrap_or("")
                    .trim()
                    .to_string();
                if !path.is_empty() {
                    return Some(PathBuf::from(path));
                }
            }
        }
    }

    None
}

pub fn start_ai_service() -> Option<Child> {
    let service_dir = ai_service_dir()?;

    // Prefer the PyInstaller-compiled binary (dist/ai-service) so the app
    // works without a Python installation on the end-user's machine.
    #[cfg(target_os = "windows")]
    let binary = service_dir.join("dist/ai-service.exe");
    #[cfg(not(target_os = "windows"))]
    let binary = service_dir.join("dist/ai-service");

    if binary.exists() {
        let child = Command::new(&binary).spawn();
        return match child {
            Ok(c) => Some(c),
            Err(e) => {
                eprintln!("[PosturePomodoro] Failed to start AI service binary: {}", e);
                None
            }
        };
    }

    // Fallback: run via Python + uvicorn (dev mode / no compiled binary).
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

/// Query the AI service for the current posture status.
#[tauri::command]
pub async fn check_posture(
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
pub async fn ai_service_status() -> bool {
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
