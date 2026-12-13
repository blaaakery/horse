//! Opening a web link in the user's browser (macOS `open`): hyperlinks in a
//! note (⌘-click) and the barn's "stall in a stall" pop-out. Only web and
//! mail links are allowed, so a note can't use this to open files or apps.

const ALLOWED_SCHEMES: [&str; 3] = ["https://", "http://", "mailto:"];

#[tauri::command]
pub fn open_link(url: String) -> Result<(), String> {
    let lower = url.to_ascii_lowercase();
    let allowed = ALLOWED_SCHEMES.iter().any(|s| lower.starts_with(s));
    if !allowed || url.starts_with('-') || url.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return Err("That link isn't allowed.".into());
    }
    std::process::Command::new("open")
        .arg(&url)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Couldn't open the link: {e}"))
}
