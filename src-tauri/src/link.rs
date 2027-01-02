//! Opening a web link in the user's browser (`open` on macOS, ShellExecute on Windows): hyperlinks in a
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
    hand_over(&url)
}

#[cfg(not(windows))]
fn hand_over(url: &str) -> Result<(), String> {
    std::process::Command::new("open")
        .arg(url)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Couldn't open the link: {e}"))
}

#[cfg(windows)]
fn hand_over(url: &str) -> Result<(), String> {
    use windows::Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL};
    use windows::core::{HSTRING, w};
    // SAFETY: both strings outlive the call; the rest are "nothing".
    let result = unsafe { ShellExecuteW(None, w!("open"), &HSTRING::from(url), None, None, SW_SHOWNORMAL) };
    // Windows answers with a number: above 32 means it worked.
    if result.0 as usize > 32 { Ok(()) } else { Err("Couldn't open the link.".into()) }
}
