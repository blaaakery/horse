// The Rust side stays thin (see docs/ARCHITECTURE.md). It opens the window, has
// a few small commands (safe saving, the Trash, the clipboard, notes opened from
// Finder, PDF export, links), and three plugins: file dialogs (Open / Save As), file access (reading
// and writing the .horse the user picked), and persisted-scope, which
// remembers which files you picked so Recent Documents still works after a
// restart. Everything else is in the web UI.
mod clipboard;
mod files;
mod link;
mod opened;
mod pdf;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        // After fs: it saves the fs scope on exit and restores it on start.
        .plugin(tauri_plugin_persisted_scope::init())
        .manage(opened::Waiting::default())
        .invoke_handler(tauri::generate_handler![
            pdf::export_pdf,
            pdf::print_page,
            link::open_link,
            files::save_file,
            files::save_kept_copy,
            files::trash_item,
            clipboard::copy_text,
            clipboard::copy_png,
            opened::take_opened,
        ])
        .build(tauri::generate_context!())
        .expect("error while running tauri application")
        .run(|_app, _event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Opened { urls } = _event {
                opened::receive(_app, urls.into_iter().filter_map(|u| u.to_file_path().ok()));
            }
        });
}
