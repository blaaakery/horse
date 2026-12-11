// The Rust side stays thin (see docs/ARCHITECTURE.md). It opens the window and
// provides two plugins: file dialogs (Open / Save As) and file access (reading
// and writing the .mnote the user picked). Everything else is in the web UI.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
