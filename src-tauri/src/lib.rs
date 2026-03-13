mod ai_service;
mod config;
mod distraction;
mod session;
mod timer;

use std::sync::{Arc, Mutex};
use tauri::{Emitter, Manager};

use ai_service::{AiServiceProcess, start_ai_service};
use timer::{TimerInner, TimerState};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            // Start the Python AI service as a background subprocess.
            let child = start_ai_service();
            app.manage(AiServiceProcess(Mutex::new(child)));

            // Spawn the native Rust timer — ticks every second, unaffected by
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
                if let Some(state) = window.try_state::<AiServiceProcess>() {
                    if let Ok(mut guard) = state.0.lock() {
                        if let Some(child) = guard.as_mut() {
                            // Send SIGTERM first so Python can release the camera
                            // gracefully via the FastAPI shutdown event. Fall back
                            // to SIGKILL after a short wait.
                            #[cfg(unix)]
                            {
                                let pid = child.id().to_string();
                                let _ = std::process::Command::new("kill")
                                    .args(["-15", &pid])
                                    .status();
                                std::thread::sleep(std::time::Duration::from_millis(2500));
                            }
                            let _ = child.kill();
                        }
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            ai_service::check_posture,
            ai_service::ai_service_status,
            distraction::check_and_pause_distractions,
            config::load_config,
            config::save_config,
            session::save_session,
            session::load_history,
            timer::timer_start,
            timer::timer_pause,
            timer::timer_resume,
            timer::timer_reset,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
