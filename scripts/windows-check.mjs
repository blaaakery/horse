// Installs the Windows installer and tries the real app: typing, saving, PDF,
// the clipboard, the Recycle Bin and opening a note from Explorer. The browser
// tests (npm run test:e2e) can't reach any of that. For a throwaway Windows
// machine such as GitHub's: it installs horse and writes in Documents\horse.
//   npx tauri build && node scripts/windows-check.mjs
import { chromium } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

if (process.platform !== "win32") throw new Error("This check only runs on Windows.");

const shots = "windows-check";
mkdirSync(shots, { recursive: true });
const work = join(tmpdir(), `horse-check-${process.pid}`);
mkdirSync(work, { recursive: true });

const powershell = (script) =>
  execFileSync("powershell", ["-NoProfile", "-STA", "-Command", script], { encoding: "utf8" }).trim();

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(what, test, limit = 30_000) {
  const end = Date.now() + limit;
  for (;;) {
    const value = await test();
    if (value) return value;
    if (Date.now() > end) throw new Error(`Gave up waiting: ${what}`);
    await wait(200);
  }
}
const passed = (what) => console.log(`ok    ${what}`);
const must = (ok, what) => {
  if (!ok) throw new Error(`Failed: ${what}`);
  passed(what);
};

/** The whole screen, so the title bar and menu bar are in it too. */
const screenshot = (name) =>
  powershell(`
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $i = New-Object System.Drawing.Bitmap $b.Width, $b.Height
    [System.Drawing.Graphics]::FromImage($i).CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
    $i.Save("${join(process.cwd(), shots, name)}.png")`);

/** A solid 2 × 2 PNG, made here so nothing has to be stored. */
function tinyPng() {
  const table = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  const crc = (bytes) => (bytes.reduce((c, b) => table[(c ^ b) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const head = Buffer.from([0, 0, 0, 2, 0, 0, 0, 2, 8, 6, 0, 0, 0]);
  const row = [0, 255, 128, 0, 255, 255, 128, 0, 255];
  return Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), chunk("IHDR", head), chunk("IDAT", deflateSync(Buffer.from([...row, ...row]))), chunk("IEND", Buffer.alloc(0))]);
}

// Install, as a double-click on the installer would.
const bundles = "src-tauri/target/release/bundle/nsis";
const installer = readdirSync(bundles).find((f) => f.endsWith("-setup.exe"));
if (!installer) throw new Error("There's no installer. Run npx tauri build first.");
execFileSync(join(bundles, installer), ["/S"]);
const horse = join(process.env.LOCALAPPDATA, "horse", "horse.exe");
await until("the installed app", () => existsSync(horse));
passed("installs without administrator rights");
must(powershell(`(Get-ItemProperty 'HKCU:\\Software\\Classes\\.horse').'(default)'`) !== "", ".horse files belong to horse");

// Playwright talks to the web view through its debugging port. WebView2 takes
// that from the environment, or from a policy when it runs as administrator
// (GitHub's machines do).
const debug = "--remote-debugging-port=9222 --remote-allow-origins=*";
const policy = "Software\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments";
for (const root of ["HKLM", "HKCU"]) {
  try {
    execFileSync("reg", ["add", `${root}\\${policy}`, "/v", "horse.exe", "/t", "REG_SZ", "/d", debug, "/f"], { stdio: "ignore" });
  } catch {
    console.log(`note  couldn't set the ${root} policy`);
  }
}
const env = { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: debug };
const app = spawn(horse, [], { env, stdio: "inherit" });
let ended = false;
app.on("exit", () => (ended = true));

// Each part runs even if one before it failed, so one run finds as much as it can.
const failures = [];
async function part(what, run) {
  try {
    await run();
  } catch (err) {
    failures.push(what);
    console.log(`FAIL  ${what}\n      ${err.message.split("\n").slice(0, 12).join("\n      ")}`);
    try {
      screenshot(`failed-${failures.length}`);
    } catch {
      // The real error matters more.
    }
  }
}

let browser;
try {
  let refusal = "";
  browser = await until("the web view", () => {
    if (ended) throw new Error("horse closed right after starting");
    return chromium.connectOverCDP("http://127.0.0.1:9222").catch((err) => {
      refusal = err.message;
      return null;
    });
  }, 40_000).catch((err) => {
    console.log(refusal);
    console.log(powershell("Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe'\" | ForEach-Object { $_.CommandLine } | Select-Object -First 1"));
    throw err;
  });
  const page = await until("the page", () => browser.contexts()[0]?.pages()[0]);
  const problems = [];
  page.on("pageerror", (e) => problems.push(String(e)));
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.setDefaultTimeout(15_000);
  await page.locator(".app").waitFor();
  passed("opens");
  const invoke = (command, args) =>
    page.evaluate(([c, a]) => window.__TAURI_INTERNALS__.invoke(c, a instanceof Array ? new Uint8Array(a) : a), [command, args]);
  const title = () => powershell(`(Get-Process horse | Where-Object MainWindowTitle | Select-Object -First 1).MainWindowTitle`);
  const documents = powershell("[Environment]::GetFolderPath('MyDocuments')");
  const draft = join(documents, "horse", "Untitled.horse");

  await part("window size", () => {
    const fits = powershell(`
      Add-Type -AssemblyName System.Windows.Forms
      Add-Type 'using System; using System.Runtime.InteropServices; public struct Box { public int L, T, R, B; } public class Win { [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out Box b); }'
      $h = (Get-Process horse | Where-Object MainWindowTitle | Select-Object -First 1).MainWindowHandle
      $b = New-Object Box
      [void][Win]::GetWindowRect($h, [ref]$b)
      $a = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
      "$($b.L) $($b.T) $($b.R) $($b.B) $($a.Width) $($a.Height)"`);
    const [left, top, right, bottom, width, height] = fits.split(" ").map(Number);
    // A window's edges include an invisible shadow.
    must(left >= -12 && top >= -12 && right <= width + 12 && bottom <= height + 12, `the window fits the screen (${fits})`);
  });

  await part("typing", async () => {
    await page.keyboard.press("Control+n");
    await page.locator(".note").click();
    await page.keyboard.press("Control+b");
    await page.keyboard.type("Orbits", { delay: 40 });
    await page.keyboard.press("Control+b");
    await page.keyboard.type(" and $", { delay: 40 });
    await page.locator("math-field:focus").waitFor();
    await page.keyboard.type("int", { delay: 40 });
    await wait(400);
    await page.keyboard.press("Tab");
    await wait(400);
    must((await page.locator(".note strong").textContent()) === "Orbits", "Ctrl+B is bold");
    must((await page.locator("math-field").first().evaluate((m) => m.value)).includes("\\int"), "int and Tab make an integral");
    await page.keyboard.press("Control+m");
  });

  await part("saving", async () => {
    await until("the note to save itself", () => existsSync(draft) && statSync(draft).size > 0);
    passed("saves itself in Documents\\horse");
    await wait(1000);
    screenshot("1-note");
    // Saving over a file, as every later save does.
    const before = statSync(draft).mtimeMs;
    await page.keyboard.type(" more", { delay: 40 });
    await until("the second save", () => statSync(draft).mtimeMs > before);
    must(readdirSync(join(documents, "horse")).every((f) => !f.startsWith(".horse-saving")), "saves again and leaves nothing behind");
  });

  await part("PDF", async () => {
    const pdf = join(work, "Orbits é.pdf");
    await invoke("export_pdf", { path: pdf, page: { width: 612, height: 792, margin: 72 } });
    const bytes = readFileSync(pdf);
    copyFileSync(pdf, join(shots, "export.pdf"));
    must(bytes.subarray(0, 5).toString() === "%PDF-" && bytes.length > 5000, `exports a PDF (${bytes.length} bytes)`);
    must(/\/MediaBox\s*\[\s*0 0 612(\.0+)? 792(\.0+)?\s*\]/.test(bytes.toString("latin1")), "the PDF is US Letter");
  });

  await part("clipboard", async () => {
    await invoke("copy_text", { text: "E = mc² θ" });
    must(powershell("[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-Clipboard") === "E = mc² θ", "copies text");
    await invoke("copy_png", [...tinyPng()]);
    const size = powershell("Add-Type -AssemblyName System.Windows.Forms; $i = [System.Windows.Forms.Clipboard]::GetImage(); \"$($i.Width)x$($i.Height)\"");
    must(size === "2x2", "copies a picture");
  });

  const other = join(work, "From Explorer.horse");
  await part("opening from Explorer", async () => {
    copyFileSync(draft, other);
    const second = spawn(horse, [other], { stdio: "ignore" });
    await until("the second horse to step aside", () => second.exitCode !== null);
    await until("the note to open", () => title().includes("From Explorer"));
    passed("opens a note from Explorer in the horse that's already running");
  });

  await part("the barn and the Recycle Bin", async () => {
    await page.keyboard.press("Control+Shift+o");
    await page.locator(".start").waitFor();
    await page.locator(".card", { hasText: "Untitled" }).first().waitFor();
    await wait(500);
    screenshot("2-barn");
    await invoke("trash_item", { path: draft });
    must(!existsSync(draft), "moves a note to the Recycle Bin");
    const refused = await invoke("trash_item", { path: other }).then(() => false, () => true);
    must(refused && existsSync(other), "won't delete anything outside Documents\\horse");
    await page.keyboard.press("Escape");
  });

  await part("full screen", async () => {
    const inner = () => page.evaluate(() => window.innerHeight);
    const normal = await inner();
    await page.keyboard.press("F11");
    await until("full screen", async () => (await inner()) > normal);
    await wait(800);
    screenshot("3-focus");
    await page.keyboard.press("F11");
    await until("the window to come back", async () => (await inner()) === normal);
    passed("full screen and back");
  });

  await part("errors", () => must(problems.length === 0, `no errors in the page${problems.map((p) => `\n      ${p}`).join("")}`));

  // Everything is saved, so nothing is asked.
  await part("closing", async () => {
    await page.keyboard.press("Control+q").catch(() => undefined);
    await until("horse to close", () => ended);
    passed("Ctrl+Q closes it");
  });
} catch (err) {
  failures.push("the whole check");
  console.log(err);
  screenshot("failed");
} finally {
  await browser?.close().catch(() => undefined);
  if (!ended) app.kill();
}
console.log(failures.length ? `\nFailed: ${failures.join(", ")}` : "\nAll of it works.");
process.exit(failures.length ? 1 : 0);
