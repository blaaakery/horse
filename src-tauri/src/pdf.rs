// Export as PDF (docs/DECISIONS.md, D-018): the web view prints itself straight
// to a file, with no print dialog. This is the one piece of macOS-specific code
// in horse. Why print instead of "render to an image": printing paginates, so a
// long note becomes several proper Letter pages, and it follows the page rules
// in src/ui/print.css.
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

/// Writes the current window's page as a PDF at `path`.
///
/// It prints into the system temporary folder first and copies the finished
/// file into place. Why: the file is written by a separate macOS print service,
/// which is not allowed to write into folders like Documents ("Printing failed
/// ... returned -61", a write-permission error); the temporary folder it can
/// write to. It also means a failed export never damages a PDF that was
/// already at `path`.
/// The paper and margin for a print job, in points (1/72 inch). Comes from
/// Format ▸ Page Style… (US Letter with 1-inch margins unless you change it).
#[derive(serde::Deserialize, Clone, Copy)]
pub struct PageSetup {
    pub width: f64,
    pub height: f64,
    pub margin: f64,
}

impl Default for PageSetup {
    fn default() -> Self {
        PageSetup { width: 612.0, height: 792.0, margin: 72.0 }
    }
}

#[tauri::command]
pub async fn export_pdf(window: tauri::WebviewWindow, path: String, page: Option<PageSetup>) -> Result<(), String> {
    let target = PathBuf::from(&path);
    let partial = partial_path();

    start_print(&window, page.unwrap_or_default(), Some(&partial))?;
    // Waiting is plain sleeping, so it runs on a worker thread (the main thread has to stay free to print).
    let waited = partial.clone();
    tauri::async_runtime::spawn_blocking(move || wait_until_written(&waited, Duration::from_secs(60)))
        .await
        .map_err(|e| format!("The PDF export stopped unexpectedly: {e}"))??;

    let copied = std::fs::copy(&partial, &target);
    let _ = std::fs::remove_file(&partial);
    copied.map(|_| ()).map_err(|e| format!("Couldn't save the PDF: {e}"))
}

/// A one-off file name in the temporary folder. It ends in ".pdf" because the
/// print system chooses the output format from the extension.
fn partial_path() -> PathBuf {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    std::env::temp_dir().join(format!("horse-export-{}-{nanos}.pdf", std::process::id()))
}

/// The print job runs on its own after we start it, so we wait for the file:
/// it must exist, be non-empty, and stop growing for a moment.
fn wait_until_written(file: &Path, limit: Duration) -> Result<(), String> {
    let started = Instant::now();
    let mut last_size = 0;
    let mut steady = 0;
    while started.elapsed() < limit {
        std::thread::sleep(Duration::from_millis(150));
        let size = std::fs::metadata(file).map(|m| m.len()).unwrap_or(0);
        if size > 0 && size == last_size {
            steady += 1;
            if steady >= 3 {
                return Ok(());
            }
        } else {
            steady = 0;
        }
        last_size = size;
    }
    Err("The PDF took too long to write, so it was cancelled.".into())
}

#[cfg(target_os = "macos")]
/// File ▸ Print…: the normal macOS print dialog, with horse's page setup.
#[tauri::command]
pub fn print_page(window: tauri::WebviewWindow, page: Option<PageSetup>) -> Result<(), String> {
    start_print(&window, page.unwrap_or_default(), None)
}

/// Prints the window's page. With `file`, silently into that PDF; without,
/// through the print dialog.
fn start_print(window: &tauri::WebviewWindow, page: PageSetup, file: Option<&Path>) -> Result<(), String> {
    use objc2::msg_send;
    use objc2::rc::Retained;
    use objc2_app_kit::{NSPrintInfo, NSPrintJobSavingURL, NSPrintSaveJob};
    use objc2_foundation::{NSMutableDictionary, NSSize, NSString, NSURL};
    use objc2_web_kit::WKWebView;

    let file = file.map(|f| f.to_string_lossy().into_owned());
    window
        .with_webview(move |view| {
            // Runs on the main thread, where AppKit wants to be called.
            // SAFETY: `inner()` is this window's WKWebView, alive for this call.
            unsafe {
                let web: &WKWebView = &*view.inner().cast();
                // Start from the app's shared print settings, as Tauri's own print code does;
                // a blank NSPrintInfo::new() makes the print system throw while rendering.
                let info: Retained<NSPrintInfo> = msg_send![&*NSPrintInfo::sharedPrintInfo(), copy];
                info.setPaperSize(NSSize::new(page.width, page.height)); // in points
                info.setTopMargin(page.margin);
                info.setBottomMargin(page.margin);
                info.setLeftMargin(page.margin);
                info.setRightMargin(page.margin);
                if let Some(file) = &file {
                    info.setJobDisposition(NSPrintSaveJob);
                    let url: Retained<NSURL> = NSURL::fileURLWithPath(&NSString::from_str(file));
                    let settings: Retained<NSMutableDictionary<NSString, objc2::runtime::AnyObject>> =
                        msg_send![&*info, dictionary];
                    let _: () = msg_send![&*settings, setObject: &*url, forKey: NSPrintJobSavingURL];
                }

                let op = web.printOperationWithPrintInfo(&info);
                let silent = file.is_some();
                op.setShowsPrintPanel(!silent);
                op.setShowsProgressPanel(!silent);
                // Run as a sheet on the window so the print system has a window to work with.
                if let Some(ns_window) = web.window() {
                    op.runOperationModalForWindow_delegate_didRunSelector_contextInfo(
                        &ns_window,
                        None,
                        None,
                        std::ptr::null_mut(),
                    );
                }
            }
        })
        .map_err(|e| format!("Couldn't start the PDF export: {e}"))
}

#[cfg(not(target_os = "macos"))]
fn start_print(_window: &tauri::WebviewWindow, _page: PageSetup, _file: Option<&Path>) -> Result<(), String> {
    Err("Export as PDF is only built for macOS so far.".into())
}
