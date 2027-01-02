# Putting out a new version

1. Change `version` in `package.json` and `src-tauri/Cargo.toml` (the app reads it from `package.json`), then run `npm install --package-lock-only` and `cargo check --manifest-path src-tauri/Cargo.toml` so the lock files follow.
2. Add a `## x.y.z` part at the top of `CHANGELOG.md`. The whole file becomes the release's text on GitHub.
3. If a dependency changed, run `npm run notices`.
4. `npm run lint`, `npm test`, `npm run test:e2e`, `cargo test --manifest-path src-tauri/Cargo.toml`. A unit test fails if steps 1 to 3 were missed.
5. Commit, then push a tag: `git tag v1.0.0 && git push origin v1.0.0`.
6. GitHub builds one app for Apple silicon and Intel and puts the `.dmg` on a **draft** release (`.github/workflows/release.yml`). Download it, open it on a Mac that has never had horse, then press Publish.

`npm run dmg` makes the same image on your own Mac, for your kind of processor only. For both kinds, run `rustup target add x86_64-apple-darwin` once, then `npm run dmg -- --universal`. Either way the script keeps your folder names, and so your username, out of the app, and stops if any are left.

## Signing

Without an Apple certificate the app has an "ad hoc" signature: it's sealed, so macOS can tell if it was damaged, but Apple doesn't vouch for it. Everyone who downloads it has to allow it in System Settings the first time (the README says how). Because the signature changes with each build, macOS may also ask again for access to Documents after an update.

To get rid of both, join the Apple Developer Program (paid, yearly) and make a **Developer ID Application** certificate. Then add these as repository secrets on GitHub (Settings ▸ Secrets and variables ▸ Actions), and the release workflow signs and notarizes by itself:

| Secret | What it is |
|---|---|
| `APPLE_CERTIFICATE` | the exported `.p12`, as base64 (`base64 -i certificate.p12`) |
| `APPLE_CERTIFICATE_PASSWORD` | the password you gave the export |
| `APPLE_SIGNING_IDENTITY` | its name, like `Developer ID Application: Your Name (TEAMID)` |
| `APPLE_ID` | your Apple account's email |
| `APPLE_PASSWORD` | an app-specific password for it, not your real one |
| `APPLE_TEAM_ID` | the ten-character team id |

Never put any of these in a file in the repository.
