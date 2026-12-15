# UMIX (YouTube mixer)

UMIX is a desktop app for macOS and Windows that puts a grid of YouTube players
and a shared mixing console in one window. Each player gets its own volume, speed,
mute, video effects and audio effects, so you can run several videos side by side
and mix them like channels on a mixer.

It is built with [Electron](https://www.electronjs.org/): every player is an
embedded Chromium `<webview>` with a small injected script that strips the YouTube
interface down to the bare video.

![UMIX with six players and the mixing console](docs/screenshot-1.jpg)

![UMIX with three players](docs/screenshot-2.jpg)

## Features

- 1 to 9 YouTube windows (6 by default), up to three per row. The `−` and `+`
  buttons in the header remove and add windows.
- Each window shows only the video and its title. Clicking the video seeks to that
  position on the timeline.
- The 🔍 button in a window's top-right corner brings back YouTube's search and
  navigation; ✕ hides them again.
- Per-channel controls on the mixer:
  - play/pause, mute, volume, speed from 0.25x to 2x (0.25x by default);
  - video effects: black & white, mirror, invert (on by default), sepia;
  - audio effects: echo, reverb, bass boost, distortion.
- Every 10–15 seconds the picture briefly "glitches" (colour and geometry
  distortions, including sudden flashes).

## Download

Ready-made builds are attached to each
[GitHub Release](https://github.com/galicky/UMIX/releases):

| Platform | File |
|---|---|
| macOS, Apple Silicon | `UMIX-<version>-mac-arm64.dmg` |
| macOS, Intel | `UMIX-<version>-mac-x64.dmg` |
| Windows installer | `UMIX-Setup-<version>-x64.exe` |
| Windows portable | `UMIX-Portable-<version>-x64.exe` |

The builds are **not signed with a developer certificate**, so the OS will warn you
on first launch:

- **macOS:** right-click the app and choose *Open*, or run
  `xattr -dr com.apple.quarantine /Applications/UMIX.app`. On recent macOS versions
  you can also allow it under *System Settings → Privacy & Security → Open Anyway*.
- **Windows:** in the SmartScreen dialog click *More info → Run anyway*.

### Verifying a download

Releases are built by the workflow in
[`.github/workflows/release.yml`](.github/workflows/release.yml) on GitHub's own
runners, not on a personal machine. Each release contains `SHA256SUMS.txt`, and the
files carry a build-provenance attestation.

```bash
# checksum (macOS / Linux)
shasum -a 256 -c SHA256SUMS.txt --ignore-missing

# checksum (Windows PowerShell)
Get-FileHash .\UMIX-Setup-<version>-x64.exe -Algorithm SHA256

# proves the file was built from this repository by that workflow (needs GitHub CLI)
gh attestation verify <downloaded file> --repo galicky/UMIX
```

## Run from source

Requires [Node.js](https://nodejs.org/) 18 or newer (22 LTS recommended).

```bash
npm install
npm start
```

## Build the installers yourself

Install dependencies first:

```bash
npm ci
```

### macOS

```bash
# for the architecture of the Mac you are on
npm run dist

# or pick explicitly
npx electron-builder --mac --arm64 --x64
```

Output in `dist/`: `UMIX-<version>-mac-arm64.dmg` and `UMIX-<version>-mac-x64.dmg`
(the unpacked `.app` is in `dist/mac-arm64/` and `dist/mac/`).

If a code-signing certificate is in your keychain, electron-builder will find it and
sign the app with it, which puts your identity into the build. To build without it:

```bash
CSC_IDENTITY_AUTO_DISCOVERY=false npx electron-builder --mac --arm64 --x64
```

Unsigned builds get an ad-hoc signature (`scripts/adhoc-sign.js`) so that the app
bundle stays valid on Apple Silicon.

### Windows

In PowerShell or cmd:

```powershell
npm run dist
```

or explicitly:

```powershell
npx electron-builder --win --x64
```

Output in `dist\`: `UMIX-Setup-<version>-x64.exe` (installer) and
`UMIX-Portable-<version>-x64.exe` (single file, no installation).

Building the Windows x64 packages from a Mac with the same command also works.
Building the macOS packages needs a Mac.

### Publishing a release

Bump `version` in `package.json`, commit, then push a matching tag. The GitHub
Actions workflow builds both platforms and publishes the release.

```bash
git tag v1.0.0
git push origin v1.0.0
```

## Project layout

- `main.js` — Electron main process
- `host-preload.js` — bridge for the quit and reload buttons
- `mixer.html` / `mixer.css` / `mixer.js` — the mixer UI (grid and console)
- `player-preload.js` — injected into every YouTube window (minimal player, video
  and audio effects)
- `docs/` — screenshots used in this README
- `scripts/adhoc-sign.js` — build hook that ad-hoc signs the macOS app
- `.github/workflows/release.yml` — builds and publishes releases

## Credits

Built with [DeepSeek](https://www.deepseek.com/) V4 Pro (`deepseek-v4-pro`) using
[opencode](https://opencode.ai/). Code review, bug fixes, the release workflow and
this README by [Claude](https://claude.ai/) Sonnet 5.5 (`claude-sonnet-5-5`) from
Anthropic.
