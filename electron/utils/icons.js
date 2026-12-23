import path from 'node:path';

// Uploaded icon files are named "<buttonId>-<timestamp>.<ext>" and live
// directly in the icons folder. Every name that reaches the file system or the
// sp-icon:// protocol must be a bare file name, so a value from a config file
// or the renderer can never point outside that folder.
const SAFE_ICON_NAME = /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,127}$/;
const BUTTON_ID = /^button-\d{1,3}$/;

export const ICON_PROTOCOL = 'sp-icon';
export const ICON_HOST = 'icons';

export function isSafeIconName(name) {
  return typeof name === 'string' && SAFE_ICON_NAME.test(name) && path.basename(name) === name;
}

export function isValidButtonId(id) {
  return typeof id === 'string' && BUTTON_ID.test(id);
}

export function resolveIconPath(iconsDir, name) {
  if (!isSafeIconName(name)) throw new Error('Invalid icon file name');
  return path.join(iconsDir, name);
}

// The uploaded file a button config points at, if any
export function iconFileOf(config) {
  return config?.icon?.type === 'image' && isSafeIconName(config.icon.value) ? config.icon.value : null;
}

// Files in the icons folder that no saved button uses (replaced icons, and
// uploads abandoned when the configuration modal was cancelled)
export function unreferencedIcons(fileNames, buttons) {
  const used = new Set(Object.values(buttons || {}).map(iconFileOf).filter(Boolean));
  return fileNames.filter(name => isSafeIconName(name) && !used.has(name));
}

// Icon file name from an sp-icon://icons/<name> URL, or null
export function iconNameFromUrl(url) {
  let parsed;
  try { parsed = new URL(url); } catch { return null; }
  if (parsed.protocol !== `${ICON_PROTOCOL}:` || parsed.hostname !== ICON_HOST) return null;
  let name;
  try { name = decodeURIComponent(parsed.pathname.replace(/^\//, '')); } catch { return null; }
  return isSafeIconName(name) ? name : null;
}
