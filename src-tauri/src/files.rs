//! The two things the fs plugin can't do safely (docs/DECISIONS.md):
//!
//! - Saving. The plugin writes over a file in place, so a crash or a full disk
//!   half way through destroys the note. Here the new bytes go to a temporary
//!   file beside it, are flushed to disk, and only then take its place.
//! - Deleting. A note goes to the Trash or Recycle Bin, not into thin air.
//!
//! Both refuse paths the web side has no business touching: saving needs a note
//! or export file that is in ~/Documents/horse or that you picked in a dialog;
//! trashing only works inside ~/Documents/horse.
use std::fs;
use std::io::Write;
use std::path::{Component, Path, PathBuf};

use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, Manager};
use tauri_plugin_fs::FsExt;

/// The kinds of file horse writes: notes and their exports.
const SAVABLE: [&str; 4] = ["horse", "docx", "md", "tex"];

/// Undoes JavaScript's `encodeURIComponent` (headers can only carry ASCII).
pub fn percent_decode(text: &str) -> Option<String> {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            let hex = text.get(i + 1..i + 3)?;
            out.push(u8::from_str_radix(hex, 16).ok()?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

/// An absolute path with no ".." in it, ending in a file type horse writes.
fn savable(path: &Path) -> bool {
    path.is_absolute()
        && !path.components().any(|c| matches!(c, Component::ParentDir))
        && path
            .extension()
            .and_then(|e| e.to_str())
            .is_some_and(|e| SAVABLE.iter().any(|s| e.eq_ignore_ascii_case(s)))
}

fn barn_root(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .document_dir()
        .map(|d| d.join("horse"))
        .map_err(|e| format!("Couldn't find your Documents folder: {e}"))
}

fn may_save(app: &AppHandle, path: &Path) -> Result<(), String> {
    let allowed = savable(path) && (path.starts_with(barn_root(app)?) || app.fs_scope().is_allowed(path));
    if allowed {
        Ok(())
    } else {
        Err("horse isn't allowed to write there. Use File ▸ Save As… and pick the place.".into())
    }
}

/// A short hidden name (dot files are never listed as notes), unique enough
/// that two saves can't collide.
fn temp_beside(target: &Path) -> PathBuf {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    target.with_file_name(format!(".horse-saving-{}-{nanos}", std::process::id()))
}

fn write_synced(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut file = fs::OpenOptions::new().write(true).create_new(true).open(path)?;
    file.write_all(bytes)?;
    file.sync_all() // on macOS this asks the disk itself to flush
}

/// Puts `bytes` at `target` so that at every moment the file there is either
/// the whole old one or the whole new one.
pub fn write_atomic(target: &Path, bytes: &[u8]) -> Result<(), String> {
    // If the path is a link, save into the file it points at and keep the link.
    let target = fs::canonicalize(target).unwrap_or_else(|_| target.to_path_buf());
    let temp = temp_beside(&target);
    let result = write_synced(&temp, bytes).and_then(|()| patiently(|| {
        // Swapping through the system keeps the old file's creation date and
        // Finder tags. If that isn't possible (some network disks), a plain
        // rename is just as safe for the contents.
        if target.exists() && swap_in(&temp, &target) {
            Ok(())
        } else {
            fs::rename(&temp, &target)
        }
    }));
    if result.is_err() {
        let _ = fs::remove_file(&temp);
    }
    result.map_err(|e| format!("Couldn't write the file ({e}). Check that the disk isn't full."))
}

/// On Windows a virus scanner or OneDrive often holds a file for a moment after
/// it changes, and nothing can replace it meanwhile. So try for a little longer.
fn patiently(attempt: impl Fn() -> std::io::Result<()>) -> std::io::Result<()> {
    let tries = if cfg!(windows) { 8 } else { 1 };
    for _ in 1..tries {
        if attempt().is_ok() {
            return Ok(());
        }
        std::thread::sleep(std::time::Duration::from_millis(50));
    }
    attempt()
}

#[cfg(target_os = "macos")]
fn swap_in(temp: &Path, target: &Path) -> bool {
    use objc2_foundation::{NSFileManager, NSFileManagerItemReplacementOptions, NSString, NSURL};
    let url = |p: &Path| NSURL::fileURLWithPath(&NSString::from_str(&p.to_string_lossy()));
    NSFileManager::defaultManager()
        .replaceItemAtURL_withItemAtURL_backupItemName_options_resultingItemURL_error(
            &url(target),
            &url(temp),
            None,
            NSFileManagerItemReplacementOptions(0),
            None,
        )
        .is_ok()
}

#[cfg(windows)]
fn swap_in(temp: &Path, target: &Path) -> bool {
    use windows::Win32::Storage::FileSystem::{REPLACEFILE_IGNORE_MERGE_ERRORS, ReplaceFileW};
    use windows::core::HSTRING;
    // SAFETY: both paths outlive the call; the rest are "nothing".
    unsafe {
        ReplaceFileW(
            &HSTRING::from(target.as_os_str()),
            &HSTRING::from(temp.as_os_str()),
            None,
            REPLACEFILE_IGNORE_MERGE_ERRORS,
            None,
            None,
        )
    }
    .is_ok()
}

#[cfg(not(any(target_os = "macos", windows)))]
fn swap_in(_temp: &Path, _target: &Path) -> bool {
    false
}

/// "Orbits.horse" → "Orbits (kept copy).horse", or "(kept copy 2)" and so on.
pub fn kept_copy_path(original: &Path) -> PathBuf {
    let stem = original.file_stem().and_then(|s| s.to_str()).unwrap_or("Untitled");
    // A copy of a copy doesn't pile up words.
    let stem = stem.split(" (kept copy").next().unwrap_or(stem);
    let ext = original.extension().and_then(|s| s.to_str()).unwrap_or("horse");
    let mut n = 1;
    loop {
        let number = if n == 1 { String::new() } else { format!(" {n}") };
        let path = original.with_file_name(format!("{stem} (kept copy{number}).{ext}"));
        if !path.exists() {
            return path;
        }
        n += 1;
    }
}

/// The path (from the "path" header) and the bytes (the body) of a save.
fn save_request<'a>(request: &'a Request<'_>) -> Result<(PathBuf, &'a [u8]), String> {
    let path = request
        .headers()
        .get("path")
        .and_then(|v| v.to_str().ok())
        .and_then(percent_decode)
        .ok_or("The save had no file name.")?;
    match request.body() {
        InvokeBody::Raw(bytes) => Ok((PathBuf::from(path), bytes)),
        InvokeBody::Json(_) => Err("The save had no contents.".into()),
    }
}

#[tauri::command]
pub fn save_file(app: AppHandle, request: Request<'_>) -> Result<(), String> {
    let (path, bytes) = save_request(&request)?;
    may_save(&app, &path)?;
    write_atomic(&path, bytes)
}

/// Saves beside `path` under a new name, for when the file there was changed by
/// someone else. Returns the new path.
#[tauri::command]
pub fn save_kept_copy(app: AppHandle, request: Request<'_>) -> Result<String, String> {
    let (original, bytes) = save_request(&request)?;
    may_save(&app, &original)?;
    let copy = kept_copy_path(&original);
    write_atomic(&copy, bytes)?;
    // So it can be read and saved again, also after a restart (persisted-scope).
    app.fs_scope()
        .allow_file(&copy)
        .map_err(|e| format!("Saved a copy, but horse may not reopen it: {e}"))?;
    Ok(copy.to_string_lossy().into_owned())
}

/// `path` with its folder resolved, if it really is inside `root` (not `root` itself).
pub fn inside(root: &Path, path: &Path) -> Option<PathBuf> {
    let root = fs::canonicalize(root).ok()?;
    let name = path.file_name()?;
    // Only the folder is resolved: if the item is a link, the link is trashed.
    let real = fs::canonicalize(path.parent()?).ok()?.join(name);
    (real.starts_with(&root) && real != root).then_some(real)
}

#[tauri::command]
pub fn trash_item(app: AppHandle, path: String) -> Result<(), String> {
    let real = inside(&barn_root(&app)?, Path::new(&path))
        .ok_or("Only things inside your horse folder can be deleted from here.")?;
    // Resolved paths start with \\?\ on Windows, which its shell doesn't take.
    move_to_trash(if cfg!(windows) { Path::new(&path) } else { &real })
}

#[cfg(target_os = "macos")]
fn move_to_trash(path: &Path) -> Result<(), String> {
    use objc2_foundation::{NSFileManager, NSString, NSURL};
    let url = NSURL::fileURLWithPath(&NSString::from_str(&path.to_string_lossy()));
    NSFileManager::defaultManager()
        .trashItemAtURL_resultingItemURL_error(&url, None)
        .map_err(|e| format!("Couldn't move it to the Trash: {}", e.localizedDescription()))
}

#[cfg(windows)]
fn move_to_trash(path: &Path) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    use windows::Win32::UI::Shell::*;
    use windows::core::PCWSTR;
    // A list of paths, each ending in a zero, with one more zero at the end.
    let from: Vec<u16> = path.as_os_str().encode_wide().chain([0, 0]).collect();
    // No questions and no progress window, except a warning where there is no
    // Recycle Bin (a network folder) and the file would be gone for good.
    let flags = FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_SILENT | FOF_NOERRORUI | FOF_WANTNUKEWARNING;
    let mut job = SHFILEOPSTRUCTW {
        wFunc: FO_DELETE,
        pFrom: PCWSTR(from.as_ptr()),
        fFlags: flags.0 as u16,
        ..Default::default()
    };
    // SAFETY: `from` outlives the call.
    let result = unsafe { SHFileOperationW(&mut job) };
    if result == 0 && !job.fAnyOperationsAborted.as_bool() {
        Ok(())
    } else {
        Err("Couldn't move it to the Recycle Bin. Another program may have it open.".into())
    }
}

#[cfg(not(any(target_os = "macos", windows)))]
fn move_to_trash(_path: &Path) -> Result<(), String> {
    Err("Deleting is only built for macOS and Windows so far.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("horse-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        fs::canonicalize(&dir).unwrap()
    }

    #[test]
    fn saving_replaces_the_whole_file_and_leaves_nothing_behind() {
        let dir = temp_dir("save");
        let note = dir.join("Orbits é.horse");
        write_atomic(&note, b"first").unwrap();
        let created = fs::metadata(&note).unwrap().created().unwrap();
        std::thread::sleep(std::time::Duration::from_millis(1100));
        write_atomic(&note, b"second").unwrap();
        assert_eq!(fs::read(&note).unwrap(), b"second");
        let after = fs::metadata(&note).unwrap().created().unwrap();
        let moved = after.duration_since(created).unwrap_or_else(|e| e.duration());
        assert!(moved.as_millis() < 500, "the creation date changed by {moved:?}");
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);
        fs::remove_dir_all(&dir).unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn a_failed_save_keeps_the_old_file() {
        use std::os::windows::fs::OpenOptionsExt;
        let dir = temp_dir("fail");
        let note = dir.join("a.horse");
        fs::write(&note, b"old").unwrap();
        // Another program has the file open and shares it with nobody.
        let held = fs::OpenOptions::new().read(true).share_mode(0).open(&note).unwrap();
        assert!(write_atomic(&note, b"new").is_err());
        drop(held);
        assert_eq!(fs::read(&note).unwrap(), b"old");
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);
        fs::remove_dir_all(&dir).unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn deleting_takes_the_note_away_and_says_so_if_it_cant() {
        let dir = std::env::temp_dir().join(format!("horse-test-bin-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let note = dir.join("Orbits é.horse");
        fs::write(&note, b"x").unwrap();
        move_to_trash(&note).unwrap();
        assert!(!note.exists());
        assert!(move_to_trash(&note).is_err());
        fs::remove_dir_all(&dir).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn a_failed_save_keeps_the_old_file() {
        use std::os::unix::fs::PermissionsExt;
        let dir = temp_dir("fail");
        let note = dir.join("a.horse");
        fs::write(&note, b"old").unwrap();
        fs::set_permissions(&dir, fs::Permissions::from_mode(0o500)).unwrap();
        assert!(write_atomic(&note, b"new").is_err());
        fs::set_permissions(&dir, fs::Permissions::from_mode(0o700)).unwrap();
        assert_eq!(fs::read(&note).unwrap(), b"old");
        fs::remove_dir_all(&dir).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn saving_through_a_link_keeps_the_link() {
        let dir = temp_dir("link");
        fs::write(dir.join("real.horse"), b"old").unwrap();
        std::os::unix::fs::symlink(dir.join("real.horse"), dir.join("link.horse")).unwrap();
        write_atomic(&dir.join("link.horse"), b"new").unwrap();
        assert!(fs::symlink_metadata(dir.join("link.horse")).unwrap().is_symlink());
        assert_eq!(fs::read(dir.join("real.horse")).unwrap(), b"new");
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn kept_copies_never_overwrite_each_other() {
        let dir = temp_dir("copy");
        let note = dir.join("Orbits.horse");
        let first = kept_copy_path(&note);
        assert_eq!(first, dir.join("Orbits (kept copy).horse"));
        fs::write(&first, b"x").unwrap();
        assert_eq!(kept_copy_path(&note), dir.join("Orbits (kept copy 2).horse"));
        assert_eq!(kept_copy_path(&first), dir.join("Orbits (kept copy 2).horse"));
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn only_note_and_export_files_can_be_written() {
        let full = |path: &str| PathBuf::from(if cfg!(windows) { format!("C:{path}") } else { path.into() });
        assert!(savable(&full("/a/b.horse")));
        assert!(savable(&full("/a/b.DOCX")));
        assert!(!savable(&full("/a/b.sh")));
        assert!(!savable(&full("/a/.zshrc")));
        assert!(!savable(&full("/a/../b.horse")));
        assert!(!savable(Path::new("b.horse")));
    }

    #[test]
    fn only_things_inside_the_barn_can_be_trashed() {
        let dir = temp_dir("trash");
        let root = dir.join("horse");
        fs::create_dir_all(root.join("Stall")).unwrap();
        fs::write(dir.join("outside.horse"), b"x").unwrap();
        assert!(inside(&root, &root.join("Stall/a.horse")).is_some());
        assert!(inside(&root, &root.join("Stall")).is_some());
        assert!(inside(&root, &root).is_none());
        assert!(inside(&root, &dir.join("outside.horse")).is_none());
        assert!(inside(&root, &root.join("Stall/../../outside.horse")).is_none());
        #[cfg(unix)] // on Windows only an administrator can make links
        {
            std::os::unix::fs::symlink(&dir, root.join("away")).unwrap();
            assert!(inside(&root, &root.join("away/outside.horse")).is_none());
        }
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn paths_survive_the_trip_through_a_header() {
        assert_eq!(percent_decode("%2Fa%2F%C3%A9%20x.horse").unwrap(), "/a/é x.horse");
        assert!(percent_decode("%zz").is_none());
    }
}
