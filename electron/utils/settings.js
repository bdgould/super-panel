// Keep in sync with METRICS_REFRESH_INTERVAL in src/utils/constants.js
// (the packaged app does not ship src/, so it can't be imported here).
// tests/settings.test.js fails if the two drift apart.
export const DEFAULT_REFRESH_INTERVAL = 6000;
export const MIN_REFRESH_INTERVAL = 1000;
export const MAX_REFRESH_INTERVAL = 300000;
// Matches the min/max on the Settings modal's grid inputs
export const MIN_GRID_SIZE = 1;
export const MAX_GRID_SIZE = 10;

// Throws if a settings object from the renderer is not safe to store.
export function validateSettings(settings) {
  if (!settings || typeof settings !== 'object') {
    throw new Error('Invalid settings object');
  }

  if ('metricsRefreshInterval' in settings) {
    const interval = settings.metricsRefreshInterval;
    if (!Number.isInteger(interval) || interval < MIN_REFRESH_INTERVAL || interval > MAX_REFRESH_INTERVAL) {
      throw new Error(
        `Refresh interval must be a whole number of ms between ${MIN_REFRESH_INTERVAL} and ${MAX_REFRESH_INTERVAL}`
      );
    }
  }

  if ('gridDimensions' in settings) {
    const grid = settings.gridDimensions;
    const valid = value => Number.isInteger(value) && value >= MIN_GRID_SIZE && value <= MAX_GRID_SIZE;
    if (!grid || typeof grid !== 'object' || Array.isArray(grid) || !valid(grid.rows) || !valid(grid.columns)) {
      throw new Error(`Grid rows and columns must be whole numbers from ${MIN_GRID_SIZE} to ${MAX_GRID_SIZE}`);
    }
  }

  if ('reduceMemory' in settings && typeof settings.reduceMemory !== 'boolean') {
    throw new Error('Reduce memory use must be on or off');
  }

  if ('aiUsage' in settings) {
    if (!settings.aiUsage || typeof settings.aiUsage !== 'object' || Array.isArray(settings.aiUsage)) {
      throw new Error('Invalid AI usage settings');
    }
    for (const [provider, config] of Object.entries(settings.aiUsage)) {
      if (!['claude', 'codex'].includes(provider) || !config || typeof config !== 'object' ||
        Array.isArray(config) || Object.keys(config).some(key => key !== 'enabled') ||
        typeof config.enabled !== 'boolean') throw new Error('Invalid AI usage provider settings');
    }
  }
}

// Settings already on disk were not always validated (an empty grid field used
// to be saved as null). Drop values that would fail validation so loading and
// saving keep working; the renderer falls back to defaults for missing keys.
export function sanitizeStoredSettings(stored) {
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
  const clean = { ...stored };
  for (const key of ['metricsRefreshInterval', 'gridDimensions', 'reduceMemory', 'aiUsage']) {
    if (!(key in clean)) continue;
    try { validateSettings({ [key]: clean[key] }); }
    catch { delete clean[key]; }
  }
  return clean;
}

export function mergeSettings(current, patch) {
  validateSettings(patch);
  return { ...current, ...patch, aiUsage: {
    claude: { enabled: false }, codex: { enabled: false },
    ...current.aiUsage, ...patch.aiUsage,
  } };
}
