import Store from 'electron-store';
import fs from 'fs';
import path from 'path';
import { app } from 'electron';
import { EventEmitter } from 'node:events';
import { DEFAULT_REFRESH_INTERVAL, mergeSettings, sanitizeStoredSettings } from '../utils/settings.js';
import { iconFileOf, isSafeIconName, isValidButtonId, resolveIconPath, unreferencedIcons } from '../utils/icons.js';

const MAX_ICON_BYTES = 512 * 1024;

const store = new Store({
  name: 'super-panel-config',
  defaults: {
    buttons: {},
    settings: {
      theme: 'rgb-dark',
      metricsRefreshInterval: DEFAULT_REFRESH_INTERVAL,
      aiUsage: { claude: { enabled: false }, codex: { enabled: false } },
    },
  },
});

export const configEvents = new EventEmitter();
export const getAppSettings = () => mergeSettings({}, sanitizeStoredSettings(store.get('settings', {})));
export const getUsageConnections = () => store.get('usageConnections', {});
export function setUsageConnection(provider, connection) {
  const connections = getUsageConnections();
  if (connection) connections[provider] = connection;
  else delete connections[provider];
  store.set('usageConnections', connections);
}
export function saveAppSettings(patch) {
  const settings = { ...mergeSettings(getAppSettings(), patch), updatedAt: Date.now() };
  const connections = getUsageConnections();
  for (const provider of ['claude', 'codex']) {
    if (settings.aiUsage[provider].enabled && !connections[provider]) {
      throw new Error(`Connect ${provider === 'claude' ? 'Claude' : 'Codex'} before enabling its card.`);
    }
  }
  store.set('settings', settings);
  configEvents.emit('settings', settings);
  return settings;
}

// Before the refresh interval was configurable, electron-store wrote the old
// fixed 2000ms default into every config file. Move those to the new default
// once. The flag keeps a later, deliberate choice of 2s from being undone.
if (!store.get('settings.refreshIntervalMigrated')) {
  if (store.get('settings.metricsRefreshInterval') === 2000) {
    store.set('settings.metricsRefreshInterval', DEFAULT_REFRESH_INTERVAL);
  }
  store.set('settings.refreshIntervalMigrated', true);
}

// Get the icons directory path
export const getIconsDir = () => {
  const userDataPath = app.getPath('userData');
  const iconsDir = path.join(userDataPath, 'icons');

  // Ensure the directory exists
  if (!fs.existsSync(iconsDir)) {
    fs.mkdirSync(iconsDir, { recursive: true });
  }

  return iconsDir;
};

// Best-effort removal of an uploaded icon file; a failure never blocks the
// config change that triggered it.
function removeIconFile(name) {
  try {
    const iconPath = resolveIconPath(getIconsDir(), name);
    if (fs.existsSync(iconPath)) fs.unlinkSync(iconPath);
  } catch (error) {
    console.warn('Failed to delete icon file:', error.message);
  }
}

// Remove icon files no saved button uses: replaced icons, and uploads left
// behind when the configuration modal was cancelled.
function removeUnreferencedIcons() {
  try {
    const files = fs.readdirSync(getIconsDir());
    unreferencedIcons(files, store.get('buttons', {})).forEach(removeIconFile);
  } catch (error) {
    console.warn('Icon cleanup failed:', error.message);
  }
}

export function setupConfigHandlers(ipcMain) {
  removeUnreferencedIcons();

  // Get all button configurations
  ipcMain.handle('config:get-buttons', () => {
    try {
      return store.get('buttons', {});
    } catch (error) {
      console.error('Error getting buttons config:', error);
      return {};
    }
  });

  // Save a button configuration
  ipcMain.handle('config:save-button', (event, buttonId, config) => {
    try {
      if (!isValidButtonId(buttonId)) {
        throw new Error('Invalid button ID');
      }
      if (!config || typeof config !== 'object' || Array.isArray(config)) {
        throw new Error('Invalid button configuration');
      }
      if (config.icon?.type === 'image' && !isSafeIconName(config.icon.value)) {
        throw new Error('Invalid icon file name');
      }

      const buttons = store.get('buttons', {});
      const previousIcon = iconFileOf(buttons[buttonId]);
      buttons[buttonId] = {
        ...config,
        updatedAt: Date.now(),
      };

      store.set('buttons', buttons);

      // The old uploaded image is no longer used by this button
      if (previousIcon && previousIcon !== iconFileOf(buttons[buttonId])) {
        removeIconFile(previousIcon);
      }

      return { success: true, button: buttons[buttonId] };
    } catch (error) {
      console.error('Error saving button config:', error);
      return { success: false, error: error.message };
    }
  });

  // Delete a button configuration
  ipcMain.handle('config:delete-button', (event, buttonId) => {
    try {
      if (!isValidButtonId(buttonId)) {
        throw new Error('Invalid button ID');
      }

      const buttons = store.get('buttons', {});
      const iconFile = iconFileOf(buttons[buttonId]);
      if (iconFile) removeIconFile(iconFile);

      delete buttons[buttonId];
      store.set('buttons', buttons);

      return { success: true };
    } catch (error) {
      console.error('Error deleting button config:', error);
      return { success: false, error: error.message };
    }
  });

  // Get application settings
  ipcMain.handle('config:get-settings', () => {
    try {
      return getAppSettings();
    } catch (error) {
      console.error('Error getting settings:', error);
      return {};
    }
  });

  // Save application settings
  ipcMain.handle('config:save-settings', (event, settings) => {
    try {
      const updatedSettings = saveAppSettings(settings);

      return { success: true, settings: updatedSettings };
    } catch (error) {
      console.error('Error saving settings:', error);
      return { success: false, error: error.message };
    }
  });

  // Upload and save icon image
  ipcMain.handle('config:upload-icon', (event, buttonId, base64Data) => {
    try {
      // buttonId becomes part of the file name, so it must be a plain slot ID
      if (!isValidButtonId(buttonId)) {
        throw new Error('Invalid button ID');
      }

      if (!base64Data || typeof base64Data !== 'string') {
        throw new Error('Invalid image data');
      }

      // Extract base64 data and mime type
      const matches = base64Data.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
      if (!matches || matches.length !== 3) {
        throw new Error('Invalid base64 format');
      }

      const mimeType = matches[1];
      const base64Content = matches[2];

      // Reject oversized uploads before decoding them (base64 is 4/3 the size)
      if (base64Content.length > Math.ceil((MAX_ICON_BYTES * 4) / 3) + 4) {
        throw new Error('Image file too large. Maximum size is 512KB');
      }

      // Validate mime type
      const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/svg+xml', 'image/x-icon'];
      if (!validTypes.includes(mimeType)) {
        throw new Error('Invalid image type. Must be PNG, JPG, SVG, or ICO');
      }

      // Get file extension from mime type
      const ext = {
        'image/png': 'png',
        'image/jpeg': 'jpg',
        'image/jpg': 'jpg',
        'image/svg+xml': 'svg',
        'image/x-icon': 'ico',
      }[mimeType];

      // Create filename: buttonId-timestamp.ext
      const timestamp = Date.now();
      const filename = `${buttonId}-${timestamp}.${ext}`;

      // Get icons directory
      const filepath = resolveIconPath(getIconsDir(), filename);

      // Write file
      const buffer = Buffer.from(base64Content, 'base64');

      // Validate file size (512KB max)
      if (buffer.length > MAX_ICON_BYTES) {
        throw new Error('Image file too large. Maximum size is 512KB');
      }

      fs.writeFileSync(filepath, buffer);

      return { success: true, filename };
    } catch (error) {
      console.error('Error uploading icon:', error);
      return { success: false, error: error.message };
    }
  });
}
