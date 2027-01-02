// The Rust side stays thin (see docs/ARCHITECTURE.md). It opens the window, has
// a few small commands (safe saving, the Trash, the clipboard, notes opened from
// Finder or Explorer, PDF export, links), and three plugins: file dialogs (Open / Save As), file access (reading
// and writing the .horse the user picked), and persisted-scope, which
// remembers which files you picked so Recent Documents still works after a
// restart. Everything else is in the web UI.
mod clipboard;
mod files;
mod link;
mod opened;
mod pdf;

/// The menu bar is part of the window on Windows, so focus mode has to hide it.
/// (The web side only asks for this on Windows.)
#[tauri::command]
fn show_menu(window: tauri::WebviewWindow, on: bool) -> Result<(), String> {
    if on { window.show_menu() } else { window.hide_menu() }.map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    // Windows starts a new horse for every note you double-click. Two at once could
    // save over each other, so the second passes its note to the first. (macOS does
    // this by itself.) This plugin has to come first.
    #[cfg(windows)]
    let builder = builder
        .plugin(tauri_plugin_single_instance::init(|app, args, folder| {
            use tauri::Manager;
            opened::from_arguments(app, args.into_iter(), std::path::Path::new(&folder));
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .setup(|app| {
            let args = std::env::args_os().map(|a| a.to_string_lossy().into_owned());
            opened::from_arguments(app.handle(), args, &std::env::current_dir().unwrap_or_default());
            Ok(())
        });
    builder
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
            show_menu,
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
