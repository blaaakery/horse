//! Notes opened from outside: a double-click in Finder, or a file dropped on
//! the Dock icon. macOS can send these before the web side exists, so the paths
//! wait here until it asks for them (src/app/useOpenedFiles.ts). Windows starts
//! horse with the path as an argument instead; if horse is already running, the
//! second one hands its arguments to the first and ends (lib.rs).
use std::path::PathBuf;
use std::sync::Mutex;

use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_fs::FsExt;

/// Told to the web side when there is something to take.
const EVENT: &str = "horse://opened";

#[derive(Default)]
pub struct Waiting(Mutex<Vec<String>>);

/// Only .horse files are taken: anything else dropped on the icon is ignored.
pub fn is_note(path: &std::path::Path) -> bool {
    path.extension().is_some_and(|e| e.eq_ignore_ascii_case("horse"))
}

/// The notes named on a command line that was typed (or clicked) in `folder`.
#[cfg(windows)]
pub fn from_arguments(app: &AppHandle, args: impl Iterator<Item = String>, folder: &std::path::Path) {
    // The first argument is horse itself. Joining leaves a full path as it is.
    receive(app, args.skip(1).map(|a| folder.join(a)).filter(|p| p.is_file()));
}

#[cfg(any(target_os = "macos", windows))]
pub fn receive(app: &AppHandle, paths: impl Iterator<Item = PathBuf>) {
    let mut any = false;
    for path in paths.filter(|p| is_note(p)) {
        // You chose this file, so horse may read and save it.
        if let Err(err) = app.fs_scope().allow_file(&path) {
            eprintln!("Couldn't allow {}: {err}", path.display());
            continue;
        }
        if let Ok(mut waiting) = app.state::<Waiting>().0.lock() {
            waiting.push(path.to_string_lossy().into_owned());
            any = true;
        }
    }
    if !any {
        return;
    }
    let _ = app.emit(EVENT, ());
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

#[tauri::command]
pub fn take_opened(waiting: tauri::State<'_, Waiting>) -> Vec<String> {
    waiting.0.lock().map(|mut w| w.drain(..).collect()).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    #[test]
    fn only_horse_files_are_notes() {
        assert!(super::is_note(std::path::Path::new("/a/b.HORSE")));
        assert!(!super::is_note(std::path::Path::new("/a/b.txt")));
    }
}
