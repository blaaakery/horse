//! Copying from a menu item (src/app/clipboard.ts). The native menu isn't a
//! click inside the web page, so WebKit can refuse to copy there; writing to
//! the macOS pasteboard from here always works.
use tauri::ipc::{InvokeBody, Request};

#[cfg(target_os = "macos")]
mod mac {
    use objc2_app_kit::{NSPasteboard, NSPasteboardTypePNG, NSPasteboardTypeString};
    use objc2_foundation::{NSData, NSString};

    pub fn put_text(board: &NSPasteboard, text: &str) -> bool {
        board.clearContents();
        // SAFETY: a constant AppKit provides.
        board.setString_forType(&NSString::from_str(text), unsafe { NSPasteboardTypeString })
    }

    pub fn put_png(board: &NSPasteboard, png: &[u8]) -> bool {
        board.clearContents();
        let data = NSData::with_bytes(png);
        // SAFETY: a constant AppKit provides.
        board.setData_forType(Some(&data), unsafe { NSPasteboardTypePNG })
    }
}

fn done(ok: bool) -> Result<(), String> {
    ok.then_some(()).ok_or_else(|| "The clipboard didn't take it. Try again.".into())
}

#[tauri::command]
pub fn copy_text(text: String) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    return done(mac::put_text(&objc2_app_kit::NSPasteboard::generalPasteboard(), &text));
    #[cfg(not(target_os = "macos"))]
    { let _ = text; done(false) }
}

/// The body is the PNG file itself.
#[tauri::command]
pub fn copy_png(request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(png) = request.body() else {
        return Err("There was no picture to copy.".into());
    };
    if !png.starts_with(b"\x89PNG") {
        return Err("That isn't a PNG picture.".into());
    }
    #[cfg(target_os = "macos")]
    return done(mac::put_png(&objc2_app_kit::NSPasteboard::generalPasteboard(), png));
    #[cfg(not(target_os = "macos"))]
    done(false)
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::mac::*;
    use objc2_app_kit::{NSPasteboard, NSPasteboardTypePNG, NSPasteboardTypeString};

    #[test]
    fn text_and_pictures_land_on_a_pasteboard() {
        // A private pasteboard, so the test never touches your clipboard.
        let board = NSPasteboard::pasteboardWithUniqueName();
        assert!(put_text(&board, "E = mc^2"));
        // SAFETY: constants AppKit provides.
        let text = board.stringForType(unsafe { NSPasteboardTypeString }).unwrap();
        assert_eq!(text.to_string(), "E = mc^2");
        assert!(put_png(&board, b"\x89PNG123"));
        let data = board.dataForType(unsafe { NSPasteboardTypePNG }).unwrap();
        assert_eq!(data.to_vec(), b"\x89PNG123");
    }
}
