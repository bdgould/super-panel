import { app, BrowserWindow, ipcMain, net, protocol } from 'electron';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { setupMetricsHandlers } from './ipc/metrics.js';
import { setupActionsHandlers } from './ipc/actions.js';
import { setupConfigHandlers, getAppSettings, getIconsDir } from './ipc/config.js';
import { ICON_PROTOCOL, iconNameFromUrl, resolveIconPath } from './utils/icons.js';
import { setupUpdater } from './updater.js';
import { setupUsageHandlers } from './ipc/usage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow;

// Uploaded button icons are served as sp-icon://icons/<file name>. Must be
// registered before the app is ready.
protocol.registerSchemesAsPrivileged([
  { scheme: ICON_PROTOCOL, privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

// Electron only allows this before the app is ready, so a change to the
// setting takes effect the next time SuperPanel starts.
if (getAppSettings().reduceMemory) {
  app.disableHardwareAcceleration();
}

function registerIconProtocol() {
  protocol.handle(ICON_PROTOCOL, request => {
    const name = iconNameFromUrl(request.url);
    if (!name) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(resolveIconPath(getIconsDir(), name)).href);
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1024,
    height: 600,
    frame: false, // Frameless for touchscreen kiosk-like experience
    fullscreen: false, // Start windowed, can toggle to fullscreen
    backgroundColor: '#0a0a0f',
    icon: path.join(__dirname, '../logo.png'), // App icon for taskbar
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      // The preload only uses contextBridge and ipcRenderer; system metrics
      // are collected in the main process, so the renderer stays sandboxed.
      sandbox: true,
    },
  });

  // Load the app
  if (process.env.NODE_ENV === 'development' || !app.isPackaged) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  // Handle window events
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Push window state to the renderer so the title bar and layout react to
  // fullscreen and maximize changes, however they were triggered (F11, the
  // title bar, or Windows itself)
  const sendState = (overrides = {}) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('window:state', { ...getWindowState(), ...overrides });
    }
  };
  // On Windows the fullscreen events fire before isFullScreen() reports the
  // new value, so send the value the event implies.
  mainWindow.on('enter-full-screen', () => sendState({ isFullscreen: true }));
  mainWindow.on('leave-full-screen', () => sendState({ isFullscreen: false }));
  for (const event of ['maximize', 'unmaximize', 'restore']) {
    mainWindow.on(event, () => sendState());
  }

  // Toggle fullscreen with F11
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F11' && input.type === 'keyDown') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
  });
}

// App lifecycle
app.whenReady().then(() => {
  if (process.argv.includes('--usage-smoke')) {
    import('./usage/smoke.js').then(({ runUsageSmoke }) => runUsageSmoke());
    return;
  }
  if (process.argv.includes('--usage-prototype')) {
    import('./usage/prototype.js').then(({ openUsagePrototype }) => openUsagePrototype());
    return;
  }
  registerIconProtocol();
  createWindow();

  // Set up IPC handlers
  setupMetricsHandlers(ipcMain);
  setupActionsHandlers(ipcMain);
  setupConfigHandlers(ipcMain);
  setupUsageHandlers(ipcMain, mainWindow);
  setupUpdater(ipcMain);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Handle quit request from renderer
ipcMain.on('app:quit', () => {
  app.quit();
});

// Handle fullscreen toggle
ipcMain.on('window:toggle-fullscreen', () => {
  if (mainWindow) {
    mainWindow.setFullScreen(!mainWindow.isFullScreen());
  }
});

// Window control handlers
ipcMain.on('window:minimize', () => {
  if (mainWindow) {
    mainWindow.minimize();
  }
});

ipcMain.on('window:maximize', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  }
});

ipcMain.on('window:close', () => {
  if (mainWindow) {
    mainWindow.close();
  }
});

function getWindowState() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    return {
      isMaximized: mainWindow.isMaximized(),
      isFullscreen: mainWindow.isFullScreen(),
      isMinimized: mainWindow.isMinimized(),
    };
  }
  return {
    isMaximized: false,
    isFullscreen: false,
    isMinimized: false,
  };
}

// Get window state
ipcMain.handle('window:get-state', () => getWindowState());
