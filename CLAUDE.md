# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

SuperPanel is an Electron-based touchscreen dashboard for Windows that displays system metrics and provides configurable action buttons. Built with React + Vite, optimized for touch interaction with swipe gestures and long-press actions.

## Development Commands

### Running the App

```bash
# Development mode (recommended)
npm run electron:dev
# Runs Vite dev server + Electron concurrently with HMR

# Vite dev server only
npm run dev

# Build for production
npm run build

# Build Windows installer
npm run electron:build:win
# Output: dist-electron/*.exe

# Unit tests (Vitest, files in tests/; *.test.jsx files run in jsdom)
npm test

# Usage-card UI regression in a real Electron window (needs `npm run build`
# first and Playwright available, e.g. `npm i --no-save playwright`)
node scripts/test-usage-ui.mjs
```

### Node Version

Use Node.js v24.11.0 (LTS). An `.nvmrc` file is provided:
```bash
nvm use
```

## Architecture

### Electron Process Model

**Main Process** (`electron/main.js`):
- Window lifecycle management
- IPC handler registration
- Frameless window with custom title bar
- Node.js runtime with full system access

**Renderer Process** (`src/`):
- React 18 SPA running in Chromium
- Context isolation enabled for security
- Communicates with main via IPC through preload script

**Preload Script** (`electron/preload.cjs`):
- **Uses CommonJS** (not ES modules) - Electron requirement
- Runs sandboxed, so it may only `require('electron')` for `contextBridge` and `ipcRenderer`
- Exposes `window.electron` API to renderer
- Security boundary - only whitelisted IPC methods exposed

### IPC Communication Pattern

All IPC follows a consistent pattern:

**Preload exposes methods:**
```javascript
window.electron.{category}.{method}()
```

**Categories:**
- `metrics.*` - System information (CPU, GPU, RAM, network, disk, temperature)
- `actions.*` - Button actions (launch app, run command, open URL, system control)
- `config.*` - Configuration persistence (get/save/delete buttons, settings)
- `window.*` - Window controls (minimize, maximize, fullscreen, close) and `onState`, which the main process pushes on fullscreen and maximize changes
- `app.*` - Application controls (quit)
- `updater.*` - Auto-update status, manual check, and restart-to-install
- `usage.*` - Claude and Codex account connection and usage readings (see AI Usage Cards)

**Handler pattern** (in `electron/ipc/*.js`):
```javascript
ipcMain.handle('category:method', async (event, ...args) => {
  try {
    // Validate inputs
    // Perform operation
    return { success: true, data: result };
  } catch (error) {
    return { success: false, error: error.message };
  }
});
```

### State Management

**React Context + Hooks** (no Redux):

- **ConfigContext** - Button configurations and settings
  - Loads from electron-store on mount
  - Provides `saveButton()`, `deleteButton()`, `executeAction()`
  - Persists to `%APPDATA%\super-panel\super-panel-config.json`

- **MetricsContext** - System metrics
  - Polls via IPC every `settings.metricsRefreshInterval` ms (default 6000, set in the Settings modal)
  - Pauses polling while the window is hidden (minimized) and refreshes immediately when shown
  - Provides the latest readings and `refresh()` for an immediate poll
  - Auto-cleanup on unmount

- **UsageContext** - AI usage status pushed from the main-process `UsageService`
  - Provides `status`, `error`, and `act(action, ...args)` for connect, refresh, disconnect, and chooseRuntime

### Component Architecture

**View Hierarchy:**
```
App
├── ConfigProvider
├── MetricsProvider
├── TitleBar (custom window controls)
└── Dashboard (view mode management)
    ├── HoneycombGrid
    │   └── HoneycombButton (12 buttons, 4x3 grid)
    ├── MetricsPanel (responsive grid: 2 cols default, 3 cols full-screen)
    │   ├── UsagePanel (Claude/Codex cards, left column, only when enabled)
    │   ├── CompactMetricCard (6 cards: CPU, GPU, RAM, Network, Disk, Temp; GPU hidden without NVIDIA)
    │   └── DetailedMetricModal (expands on long-press)
    └── ButtonConfigModal
```

**Key Patterns:**
- All components use React hooks (no classes)
- CSS Modules for scoped styling
- Long-press (800ms) to configure buttons or expand metrics
- Swipe gestures for view navigation

### Custom Hooks

**useLongPress** (`src/hooks/useLongPress.js`):
- Detects tap and 800ms press-and-hold with Pointer Events (one path for touch, pen, and mouse)
- Cancels if movement > 10px; ignores non-primary pointers and mouse buttons
- `onPressEnd` runs whenever a press ends (release, cancel, leave, or movement), so pressed styling never sticks
- Returns props to spread on elements: `{onPointerDown, onPointerUp, onPointerCancel, onPointerLeave, onPointerMove, onContextMenu}`
- Keyboard activation is separate: buttons use `onClick` with `event.detail === 0`; cards handle Enter/Space

**useModal** (`src/hooks/useModal.js`):
- Shared dialog behaviour: Escape closes, focus moves in and is trapped, focus returns on close
- Spread its props on the dialog element (it sets `role="dialog"` and `aria-modal`)
- The Dashboard ignores swipes while any `[aria-modal="true"]` element exists

**useWindowState** (`src/hooks/useWindowState.js`):
- Maximize/fullscreen state from `window.electron.window.onState`
- `App` sets the `--titlebar-height` CSS variable from it (0 in fullscreen, where the title bar becomes an Exit fullscreen button)

**useSwipe** (`src/hooks/useSwipe.js`):
- Detects directional swipes
- Requires 50px distance + 0.3 px/ms velocity
- Used for view mode switching (buttons/split/metrics)

### Touch Optimization

**Critical for responsive touch:**
- All interactive elements use `touch-action: manipulation` (prevents 300ms delay)
- Minimum 44x44px touch targets (except view indicator which relies on swipe)
- Visual feedback within 100ms
- No text selection on body (enabled for inputs)

## Button Action Types

Configured via `ButtonConfigModal`, executed via `ConfigContext.executeAction()`:

1. **launch-app** - Execute application
   - `actionData: { path, args[] }`
   - `.exe`/`.com`: `spawn` detached with no shell (args passed verbatim); resolves once started, never waits for exit
   - Other paths (`.lnk`, `.bat`, documents): `shell.openPath`; args are rejected for these
   - Logic lives in `electron/utils/launch.js` so it can be unit-tested

2. **run-command** - PowerShell command
   - `actionData: { command }`
   - Runs in PowerShell.exe shell

3. **open-url** - Open URL/file
   - `actionData: { url }`
   - Uses electron.shell.openExternal

4. **system-control** - System actions
   - `actionData: { action }` (lock, sleep, restart, shutdown, volume-up/down/mute)
   - Uses Windows rundll32/PowerShell commands

## Styling System

**Theme** (`src/styles/theme.css`):
- CSS custom properties (no preprocessor)
- RGB dark theme: cyan, magenta, purple accents
- Background: #0a0a0f (very dark)
- Color-coded status: green (< 50%), yellow (50-80%), red (> 80%)

**Global** (`src/styles/global.css`):
- CSS reset
- Touch optimizations (`touch-action: manipulation`)
- Base typography
- Animation keyframes (fadeIn, scaleIn, slideInLeft/Right)

**Component Styles**:
- CSS Modules (`.module.css`)
- Scoped per component
- Use theme variables: `var(--color-accent-cyan)`

## Configuration Storage

**Location:** `%APPDATA%\super-panel\super-panel-config.json` (uploaded icons go in `%APPDATA%\super-panel\icons\`)

**Structure:**
```json
{
  "buttons": {
    "button-0": {
      "label": "Calculator",
      "icon": "🔢",
      "color": "#00d9ff",
      "actionType": "launch-app",
      "actionData": { "path": "C:\\Windows\\System32\\calc.exe" },
      "updatedAt": 1234567890
    }
  },
  "settings": {
    "theme": "rgb-dark",
    "metricsRefreshInterval": 6000,
    "refreshIntervalMigrated": true,
    "gridDimensions": { "rows": 3, "columns": 4 }
  }
}
```

Settings are validated in `electron/utils/settings.js` (`validateSettings`), which has no Electron import so tests can load it. `metricsRefreshInterval` must be an integer from 1000 to 300000, `gridDimensions` rows and columns integers from 1 to 10, and `reduceMemory` a boolean. `reduceMemory` (Settings → Performance, off by default) makes `electron/main.js` call `app.disableHardwareAcceleration()` before the app is ready, so it only applies at the next start. Values already on disk that fail validation are dropped on load by `sanitizeStoredSettings`. Two pairs of constants must stay in sync, and `tests/settings.test.js` fails if they drift: `DEFAULT_REFRESH_INTERVAL` (`electron/utils/settings.js`) with `METRICS_REFRESH_INTERVAL` (`src/utils/constants.js`), and `MIN_GRID_SIZE`/`MAX_GRID_SIZE` with `GRID_SIZE`. The main process cannot import from `src/` because the packaged app ships only `dist/` and `electron/`. On startup, a stored value of exactly 2000 (the old fixed default) is migrated once to the new default, and `refreshIntervalMigrated` records that.

**Default buttons:** 12 slots (button-0 through button-11) in 4x3 honeycomb grid. Button IDs must match `button-<n>`.

**Uploaded icons:** stored as `<buttonId>-<timestamp>.<ext>` in the icons folder and shown through the privileged `sp-icon://icons/<name>` protocol registered in `electron/main.js` (works from both the dev server and `file://`). `electron/utils/icons.js` validates every name so nothing resolves outside the folder. Saving a button deletes the image it replaced, and startup deletes icon files no button references.

## AI Usage Cards

Opt-in Claude and Codex usage dials. User docs: `docs/ai-usage.md`; design and validation record: `docs/ai-usage-plan.md`, `docs/ai-usage-validation.md`.

- Main process: `electron/usage/service.js` (`UsageService`: polling every 3 min while visible, backoff, retry-after, coalescing), `providers/claude.js` (undocumented claude.ai web API through an isolated session; cookies encrypted with `safeStorage`), `providers/codex.js` + `rpc.js` (private `codex app-server` child over stdio JSON-RPC, own `CODEX_HOME`, keyring credentials), `normalize.js`, `errors.js`. IPC in `electron/ipc/usage.js`.
- Renderer: `UsageContext`, `src/components/UsagePanel/`, `src/components/ConfigModal/UsageSettings.jsx`, `src/utils/usage.js`.
- Two-step opt-in: Connect is immediate; "Show on dashboard" is saved with Settings. `saveAppSettings` refuses to enable a provider without a stored connection.
- Only curated `publicError()` messages and normalized readings cross IPC; never credentials or raw responses.
- Never fabricate readings: at a reset the old percentage is withheld until a new reading; readings older than `USAGE_STALE_MS` (defined in both the service and `src/utils/usage.js`, test-enforced) lose their pace tick.
- While a Claude workspace choice is pending, polling stops until the user picks one in Settings.
- Diagnostics: `electron . --usage-smoke` and `electron . --usage-prototype` (see `electron/main.js`).

## View Modes

Three modes controlled by `Dashboard` state:

1. **BUTTONS_ONLY** - Honeycomb grid full-width
2. **SPLIT** - Side-by-side grid + metrics (default)
3. **METRICS_ONLY** - Metrics full-width, 3-column grid

Navigation:
- Swipe left/right to cycle through modes
- Click view indicator dots (bottom center)
- Smooth transitions with staggered card animations

## Important Files

**Must use CommonJS:**
- `electron/preload.cjs` - Electron's preload scripts require CommonJS

**Entry Points:**
- `index.html` - Root HTML (must be in project root for Vite)
- `src/main.jsx` - React entry
- `electron/main.js` - Electron main process

**Build Config:**
- `vite.config.js` - Dev server on :5173, base path './'
- `package.json` build section - electron-builder config for Windows installer

## Common Modifications

### GPU Metrics

- `electron/ipc/gpu.js` calls `nvidia-smi` directly (NVIDIA only). systeminformation's `graphics()` is not used for this because its nvidia-smi lookup fails on Windows.
- Looks in System32, then `Program Files\NVIDIA Corporation\NVSMI`, then the newest copy in the DriverStore. The path is cached.
- When nvidia-smi is missing or fails, the handler returns `{ available: false, reason }` and waits 60s before retrying.
- The Temperature card shows CPU temperature when a sensor exists, otherwise the first GPU's temperature.

### Network Metrics

- `electron/ipc/network.js` reads per-adapter byte counters from the `MSFT_NetAdapter` and `MSFT_NetAdapterStatisticsSettingData` CIM classes (one PowerShell call per poll, about 300ms), keyed by connection name such as "Wi-Fi".
- Do not switch back to systeminformation's `networkStats()` on Windows. It skips adapters whose `Win32_NetworkAdapter.NetEnabled` is blank, which some Wi-Fi drivers leave empty, so the active adapter reports 0 bytes forever.
- Rates are computed from the change in counters between polls. The first poll reads 0, and calls less than 500ms apart reuse the previous rate.
- Card totals count connected physical adapters only, because VPN and virtual adapter traffic also crosses a physical adapter. If none are connected, all connected adapters count.
- IP and MAC addresses come from `os.networkInterfaces()`, so no extra process is spawned.

### Adding a New Metric

1. Add IPC handler in `electron/ipc/metrics.js`
2. Expose in `electron/preload.cjs` under `window.electron.metrics`
3. Add to `MetricsContext` state and fetch method
4. Create compact card in `MetricsPanel`
5. Create detail component in `src/components/MetricsPanel/`

### Adding a New Button Action Type

1. Add to `ACTION_TYPES` in `src/utils/constants.js`
2. Add handler in `electron/ipc/actions.js`
3. Add case in `ConfigContext.executeAction()`
4. Add form fields in `ButtonConfigModal`

### Modifying Touch Gestures

- Long-press duration: `LONG_PRESS_DURATION` in `src/utils/constants.js` (default 800ms)
- Swipe threshold: `SWIPE_THRESHOLD` (default 50px) and `SWIPE_VELOCITY_THRESHOLD` (default 0.3 px/ms)

## CI, Releases, and Auto-Update

**Workflow:** `main` is protected. Work on a feature branch and open a pull request.

- `.github/workflows/ci.yml` runs on every pull request on `windows-latest`. It runs `npm ci`, `npm test`, `npm run build`, and an unpacked `electron-builder --win --dir` package.
- `.github/workflows/release.yml` runs on every push to `main`, which in practice means every merged PR. Changes that only touch Markdown, `docs/`, or `LICENSE` don't trigger it. It reruns CI, builds the NSIS installer, and creates a GitHub release with tag `vX.Y.Z` that contains `SuperPanel-Setup-X.Y.Z.exe`, its `.blockmap`, and `latest.yml`.

**Versioning** (`scripts/next-version.mjs`): each release bumps the patch number of the latest `v*` tag. For a minor or major release, raise `version` in `package.json` in the PR. A version higher than the latest tag is used as is. CI sets the version only for the build and never commits to `main`, so `package.json` on `main` can lag behind the released version.

**Auto-update** (`electron/updater.js`, using `electron-updater`):
- Runs only in packaged builds. In dev builds the status is `disabled`.
- Checks 10s after launch and every 4 hours after that. Updates download automatically and install on the next quit, or right away from the "Restart to update" button in the title bar or in Settings.
- The update feed is the `build.publish` GitHub config in `package.json`, which electron-builder writes into `resources/app-update.yml`. The repo is public, so no token is needed at runtime.
- The installer is unsigned. Without a `publisherName`, electron-updater skips signature checks. If you add code signing later, set `CSC_LINK` and `CSC_KEY_PASSWORD` secrets for the release job.
- Keep `nsis.artifactName` free of spaces. GitHub renames uploaded assets that contain spaces, which breaks the URLs in `latest.yml`.

## Security Considerations

- Context isolation enabled (`contextIsolation: true`)
- Node integration disabled in renderer (`nodeIntegration: false`)
- Renderer sandbox enabled (`sandbox: true`); systeminformation runs in the main process
- All IPC calls validated in main process handlers
- No eval() or unsafe HTML rendering
- run-command and system-control use PowerShell by design; launch-app never uses a shell
- Icon file names and button IDs validated before any file system access

## Debugging

**Dev Mode:**
- DevTools auto-open in development
- Vite HMR for React components
- Console logs visible in DevTools (renderer) and terminal (main process)

**Production:**
- DevTools are not opened automatically, but Electron's default menu still binds Ctrl+Shift+I and Ctrl+R
- Loads from `dist/index.html` instead of dev server
- Main process logs to terminal if run from command line

**Common Issues:**
- Port 5173 in use: Kill existing Vite process
- Preload script errors: Ensure using `.cjs` extension
- IPC not working: Check preload script is loaded and context isolation is on
- Metrics not updating: Verify polling interval and IPC handlers registered
