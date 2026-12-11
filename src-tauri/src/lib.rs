// The Rust side stays thin (see docs/ARCHITECTURE.md). For now it only opens
// the window. Menus, file dialogs and recent files arrive in later milestones.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
