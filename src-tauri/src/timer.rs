use std::sync::{Arc, Mutex};

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

#[derive(Default)]
pub struct TimerInner {
    pub running: bool,
    pub time_left: u32, // seconds
}

pub struct TimerState(pub Arc<Mutex<TimerInner>>);

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn timer_start(state: tauri::State<'_, TimerState>, duration: u32) {
    let mut inner = state.0.lock().unwrap();
    inner.time_left = duration;
    inner.running = true;
}

#[tauri::command]
pub fn timer_pause(state: tauri::State<'_, TimerState>) {
    state.0.lock().unwrap().running = false;
}

#[tauri::command]
pub fn timer_resume(state: tauri::State<'_, TimerState>) {
    state.0.lock().unwrap().running = true;
}

#[tauri::command]
pub fn timer_reset(state: tauri::State<'_, TimerState>) {
    let mut inner = state.0.lock().unwrap();
    inner.running = false;
    inner.time_left = 0;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn timer_inner_default_is_stopped() {
        let t = TimerInner::default();
        assert!(!t.running);
        assert_eq!(t.time_left, 0);
    }

    #[test]
    fn tick_decrements_time() {
        let mut inner = TimerInner { running: true, time_left: 10 };
        // Mirrors the loop body in lib.rs
        if inner.running && inner.time_left > 0 {
            inner.time_left -= 1;
            if inner.time_left == 0 { inner.running = false; }
        }
        assert_eq!(inner.time_left, 9);
        assert!(inner.running);
    }

    #[test]
    fn tick_stops_at_zero() {
        let mut inner = TimerInner { running: true, time_left: 1 };
        if inner.running && inner.time_left > 0 {
            inner.time_left -= 1;
            if inner.time_left == 0 { inner.running = false; }
        }
        assert_eq!(inner.time_left, 0);
        assert!(!inner.running);
    }

    #[test]
    fn idle_timer_is_not_ticked() {
        let mut inner = TimerInner { running: false, time_left: 5 };
        if inner.running && inner.time_left > 0 {
            inner.time_left -= 1;
            if inner.time_left == 0 { inner.running = false; }
        }
        assert_eq!(inner.time_left, 5);
    }

    #[test]
    fn multiple_ticks_count_down() {
        let mut inner = TimerInner { running: true, time_left: 3 };
        for _ in 0..3 {
            if inner.running && inner.time_left > 0 {
                inner.time_left -= 1;
                if inner.time_left == 0 { inner.running = false; }
            }
        }
        assert_eq!(inner.time_left, 0);
        assert!(!inner.running);
    }
}
