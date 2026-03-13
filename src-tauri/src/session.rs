use serde::{Deserialize, Serialize};
use crate::config::{data_dir, read_json, write_json};

const MAX_HISTORY: usize = 365;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub date: String,   // "YYYY-MM-DD"
    pub timestamp: i64, // unix seconds
    pub pomodoros: u32,
    pub focus_secs: u32,
    pub good_secs: u32,
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

pub fn trim_history(history: &mut Vec<Session>) {
    if history.len() > MAX_HISTORY {
        let excess = history.len() - MAX_HISTORY;
        history.drain(0..excess);
    }
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

#[tauri::command]
pub async fn save_session(app: tauri::AppHandle, session: Session) -> Result<(), String> {
    let path = data_dir(&app)?.join("history.json");
    let mut history: Vec<Session> = read_json::<Vec<Session>>(&path).unwrap_or_default();
    history.push(session);
    trim_history(&mut history);
    write_json(&path, &history)
}

#[tauri::command]
pub async fn load_history(app: tauri::AppHandle) -> Result<Vec<Session>, String> {
    let path = data_dir(&app)?.join("history.json");
    Ok(read_json::<Vec<Session>>(&path).unwrap_or_default())
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    fn make_session(i: u32) -> Session {
        Session {
            date: format!("2024-01-01"),
            timestamp: i as i64,
            pomodoros: 1,
            focus_secs: 1500,
            good_secs: 1200,
        }
    }

    #[test]
    fn trim_no_op_when_under_limit() {
        let mut history: Vec<Session> = (0..10).map(make_session).collect();
        trim_history(&mut history);
        assert_eq!(history.len(), 10);
    }

    #[test]
    fn trim_no_op_at_exact_limit() {
        let mut history: Vec<Session> = (0..MAX_HISTORY as u32).map(make_session).collect();
        trim_history(&mut history);
        assert_eq!(history.len(), MAX_HISTORY);
    }

    #[test]
    fn trim_removes_oldest_entries() {
        // MAX_HISTORY + 2 entries: timestamps 0..=MAX_HISTORY+1
        let n = MAX_HISTORY as u32 + 2;
        let mut history: Vec<Session> = (0..n).map(make_session).collect();
        trim_history(&mut history);
        assert_eq!(history.len(), MAX_HISTORY);
        // The two oldest (timestamp 0 and 1) should be gone
        assert_eq!(history[0].timestamp, 2);
        assert_eq!(history[MAX_HISTORY - 1].timestamp, n as i64 - 1);
    }

    #[test]
    fn trim_empty_history_is_noop() {
        let mut history: Vec<Session> = vec![];
        trim_history(&mut history);
        assert!(history.is_empty());
    }
}
