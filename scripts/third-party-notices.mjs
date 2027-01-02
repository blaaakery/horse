// Writes THIRD-PARTY-NOTICES.txt: the licenses of everything that ships inside
// the app (npm packages, fonts and Rust crates). Help ▸ Third-Party Notices
// shows it. Run it after changing a dependency: npm run notices
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const LICENSE_FILE = /^(licen[sc]e|copying|notice|copyright)/i;

/** The text of every license file in a package's own folder. */
function licenseTexts(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((f) => f.isFile() && LICENSE_FILE.test(f.name))
    .map((f) => readFileSync(join(dir, f.name), "utf8").replace(/\r\n/g, "\n").trim())
    .filter(Boolean);
}

const MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

/** Some packages leave the text out. Where MIT is offered, that's the one horse uses. */
const fallback = (license) => (/\bMIT\b/.test(license) ? [`Copyright (c) the authors of each package above\n\n${MIT}`] : []);

/** MathLive carries KaTeX's math fonts without repeating their license. */
const KATEX = {
  name: "KaTeX fonts",
  version: "(inside mathlive)",
  license: "MIT",
  url: "https://github.com/KaTeX/katex-fonts",
  texts: [`Copyright (c) 2013-2020 Khan Academy and other contributors\n\n${MIT}`],
};

const cleanUrl = (repo) => (typeof repo === "string" ? repo : (repo?.url ?? "")).replace(/^git\+/, "").replace(/\.git$/, "");

function npmPackages() {
  const { packages } = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8"));
  return Object.entries(packages)
    .filter(([path, p]) => path !== "" && !p.dev && !p.optional && existsSync(join(root, path, "package.json")))
    .map(([path]) => {
      const pkg = JSON.parse(readFileSync(join(root, path, "package.json"), "utf8"));
      return { name: pkg.name, version: pkg.version, license: pkg.license ?? "see text", url: cleanUrl(pkg.repository), texts: licenseTexts(join(root, path)) };
    });
}

/** What each download is built for. Both lists go in the one file. */
const TARGETS = ["aarch64-apple-darwin", "x86_64-pc-windows-msvc"];

function crates() {
  const cargo = (...args) =>
    execFileSync("cargo", [...args, "--manifest-path", join(root, "src-tauri/Cargo.toml")], { encoding: "utf8", maxBuffer: 1 << 28 });
  const found = new Map();
  for (const target of TARGETS) {
    // "normal" leaves out crates only used while building or testing.
    const shipped = new Set(
      cargo("tree", "--edges", "normal", "--prefix", "none", "--target", target, "--format", "{p}")
        .split("\n")
        .map((line) => line.split(" ").slice(0, 2).join(" ").replace(" v", " "))
        .filter(Boolean),
    );
    for (const p of JSON.parse(cargo("metadata", "--format-version", "1", "--filter-platform", target)).packages) {
      if (p.name === "horse" || !shipped.has(`${p.name} ${p.version}`)) continue;
      found.set(p.id, { name: p.name, version: p.version, license: p.license ?? "see text", url: cleanUrl(p.repository), texts: licenseTexts(dirname(p.manifest_path)) });
    }
  }
  return [...found.values()];
}

const all = [KATEX, ...npmPackages(), ...crates()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));

// Packages that share the same words are listed together above them (spacing aside).
const byText = new Map();
const bare = [];
for (const p of all) {
  const texts = p.texts.length ? p.texts : fallback(p.license);
  if (texts.length === 0) bare.push(p);
  for (const text of texts) {
    const key = text.replace(/\s+/g, " ");
    const entry = byText.get(key) ?? { text, packages: [] };
    entry.packages.push(p);
    byText.set(key, entry);
  }
}

const line = "=".repeat(72);
const label = (p) => `${p.name} ${p.version} (${p.license})${p.url ? `\n  ${p.url}` : ""}`;
const out = [
  "horse is built with the open-source software and fonts below. Thank you to\neveryone who made them. The source of each one is at the address under its name.\n",
  ...(bare.length ? [`${line}\nThese name their license but don't include its text:\n\n${bare.map(label).join("\n")}\n\nMPL-2.0: https://mozilla.org/MPL/2.0/\nBSD-3-Clause: https://opensource.org/license/bsd-3-clause\n`] : []),
  ...[...byText.values()].map(({ text, packages }) => `${line}\n${packages.map(label).join("\n")}\n${line}\n\n${text}\n`),
].join("\n");

writeFileSync(join(root, "THIRD-PARTY-NOTICES.txt"), out);
console.log(`THIRD-PARTY-NOTICES.txt: ${all.length} packages`);
for (const p of bare) console.log("  no license text in the package:", p.name, p.license);
