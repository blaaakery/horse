// The Rust side stays thin (see docs/ARCHITECTURE.md). It opens the window and
// provides three plugins: file dialogs (Open / Save As), file access (reading
// and writing the .mnote the user picked), and persisted-scope, which
// remembers which files you picked so Recent Documents still works after a
// restart. Everything else is in the web UI.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        // After fs: it saves the fs scope on exit and restores it on start.
        .plugin(tauri_plugin_persisted_scope::init())
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
