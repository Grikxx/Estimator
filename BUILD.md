# Desktop builds

Use Node.js 22.12 or newer (Node 22 recommended) and npm. `.nvmrc` selects Node 22. Build commands never publish. All outputs are in `release/`.

## Linux x64

```sh
nvm use
npm ci
npm run lint
npm test
npm run dist:linux
chmod +x release/Marg-Pharma-ERP-2.0.0-linux-x86_64.AppImage
./release/Marg-Pharma-ERP-2.0.0-linux-x86_64.AppImage
npm run test:appimage
```

The AppImage was built and launched on this Linux desktop. Its automated smoke check created a local user, opened the home and quotation form, exercised Escape and the calculator, and captured no renderer errors. Screenshot: `release/verification/appimage-home.png`.

A desktop display is required for Electron tests. On headless Linux, run the UI tests under an installed Xvfb: `xvfb-run -a npm run test:ui`. AppImage hosts may need FUSE 2. If FUSE is unavailable, use `APPIMAGE_EXTRACT_AND_RUN=1 ./release/Marg-Pharma-ERP-2.0.0-linux-x86_64.AppImage`.

The system Node in the build environment was 20.18.1. Node 22 commands were run with `npm exec --yes --package=node@22 -- npm run <script>`; use that wrapper if nvm is unavailable.

## Windows x64 — NSIS installer and portable

The Linux cross-build was attempted with `npm run dist:win` and failed with `spawn wine ENOENT`. Wine is absent. No completed Windows installer or portable executable is claimed. The incomplete NSIS intermediate was moved to `release/verification/incomplete-setup.exe.failed`; it is not usable. Build log: `release/verification/windows-build.log`.

On a Windows 10/11 x64 desktop:

1. Install Node.js 22 LTS x64 with npm.
2. Copy this checkout (including package-lock.json), excluding `node_modules` and `release`. Do not copy Linux dependencies.
3. Open PowerShell in the checkout and run:

```powershell
node --version
npm ci
npm run lint
npm run test:unit
npm run build
npm run test:ui
npm run dist:win
```

Expected complete artifacts:

- `release/Marg-Pharma-ERP-2.0.0-Setup-x64.exe` — NSIS, install-directory chooser.
- `release/Marg-Pharma-ERP-2.0.0-Portable-x64.exe` — portable launcher.

Launch both outputs and exercise login, Alt+E, save, PDF export, conversion and reopen persistence. Windows binaries are unsigned unless signing credentials are configured separately. No signing credentials, upload, remote update or publication is configured here.

## Scope and storage

Only `dist`, `electron`, the package metadata and license are packaged. Legacy server/UI source is retained for local history but excluded from the rebuilt app. Runtime data is IndexedDB (`marg-pharma-v1`) in Electron's user-data profile; use Digital → Backup/Restore to move books. The app opens directly to the Home screen with no login page or password required, and there is no automatic migration from the legacy Estimator data format.

Use Node 22 and the lockfile for repeatable installs. `npm audit --omit=dev` reported zero production dependency advisories at verification. Build tooling has transitive audit advisories; it is not included in the renderer bundle.
