// Things that must agree before a version goes out (docs/RELEASING.md).
import { expect, it } from "vitest";
import { dependencies, version } from "../../package.json";
import lockText from "../../package-lock.json?raw";
import cargoLock from "../../src-tauri/Cargo.lock?raw";
import cargoToml from "../../src-tauri/Cargo.toml?raw";
import tauriConf from "../../src-tauri/tauri.conf.json?raw";
import changelog from "../../CHANGELOG.md?raw";
import notices from "../../THIRD-PARTY-NOTICES.txt?raw";
import { ISSUES_URL, RELEASES_URL } from "./links";

it("has one version number everywhere", () => {
  expect(cargoToml).toContain(`\nversion = "${version}"\n`);
  expect(cargoLock).toContain(`name = "horse"\nversion = "${version}"\n`);
  expect(JSON.parse(tauriConf)).toMatchObject({ version: "../package.json" });
  expect(changelog).toContain(`## ${version}`);
});

it("credits every package it's built with (npm run notices)", () => {
  const lock = JSON.parse(lockText) as { packages: Record<string, { version: string }> };
  for (const name of Object.keys(dependencies)) {
    expect(notices).toContain(`${name} ${lock.packages[`node_modules/${name}`]?.version} (`);
  }
});

it("links to its own pages", () => {
  expect(RELEASES_URL).toBe("https://github.com/blaaakery/horse/releases");
  expect(ISSUES_URL).toBe("https://github.com/blaaakery/horse/issues");
});
