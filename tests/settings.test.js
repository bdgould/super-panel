import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REFRESH_INTERVAL,
  MAX_REFRESH_INTERVAL,
  MIN_REFRESH_INTERVAL,
  validateSettings,
  mergeSettings,
  sanitizeStoredSettings,
  MIN_GRID_SIZE,
  MAX_GRID_SIZE,
} from '../electron/utils/settings.js';
import { GRID_SIZE, METRICS_REFRESH_INTERVAL, METRICS_REFRESH_OPTIONS } from '../src/utils/constants.js';

describe('refresh interval defaults', () => {
  it('main process default matches the renderer default', () => {
    expect(DEFAULT_REFRESH_INTERVAL).toBe(METRICS_REFRESH_INTERVAL);
  });

  it('every refresh option in the settings modal passes validation', () => {
    for (const option of METRICS_REFRESH_OPTIONS) {
      expect(() => validateSettings({ metricsRefreshInterval: option.value })).not.toThrow();
    }
  });
});

describe('AI usage settings', () => {
  it('defaults both providers to disabled and preserves independent provider updates', () => {
    expect(mergeSettings({}, {}).aiUsage).toEqual({ claude: { enabled: false }, codex: { enabled: false } });
    const first = mergeSettings({ theme: 'rgb-dark' }, { aiUsage: { codex: { enabled: true } } });
    const second = mergeSettings(first, { aiUsage: { claude: { enabled: true } } });
    expect(second.aiUsage).toEqual({ claude: { enabled: true }, codex: { enabled: true } });
    expect(second.theme).toBe('rgb-dark');
  });
  it.each([null, [], { other: { enabled: true } }, { claude: { enabled: 'yes' } },
    { claude: { enabled: true, token: 'secret' } }])('rejects invalid usage settings: %s', aiUsage => {
    expect(() => validateSettings({ aiUsage })).toThrow('AI usage');
  });
});

describe('grid dimensions', () => {
  it('main process bounds match the Settings modal bounds', () => {
    expect([MIN_GRID_SIZE, MAX_GRID_SIZE]).toEqual([GRID_SIZE.MIN, GRID_SIZE.MAX]);
  });
  it('accepts whole numbers from 1 to 10', () => {
    expect(() => validateSettings({ gridDimensions: { rows: 1, columns: 10 } })).not.toThrow();
  });
  it.each([null, [], { rows: 3 }, { rows: 0, columns: 4 }, { rows: 3, columns: 11 },
    { rows: NaN, columns: 4 }, { rows: '3', columns: 4 }, { rows: 2.5, columns: 4 }])(
    'rejects %s', gridDimensions => {
      expect(() => validateSettings({ gridDimensions })).toThrow('Grid');
    });
});

describe('sanitizeStoredSettings', () => {
  it('drops a grid saved blank by older versions so settings still load and save', () => {
    const stored = { theme: 'rgb-dark', gridDimensions: { rows: null, columns: 4 }, metricsRefreshInterval: 6000 };
    const clean = sanitizeStoredSettings(stored);
    expect(clean).toEqual({ theme: 'rgb-dark', metricsRefreshInterval: 6000 });
    expect(() => mergeSettings(clean, { gridDimensions: { rows: 3, columns: 4 } })).not.toThrow();
  });
  it('keeps valid values and tolerates a missing store', () => {
    const stored = { gridDimensions: { rows: 2, columns: 5 }, aiUsage: { claude: { enabled: true } } };
    expect(sanitizeStoredSettings(stored)).toEqual(stored);
    expect(sanitizeStoredSettings(undefined)).toEqual({});
  });
});

describe('reduce memory setting', () => {
  it.each([true, false])('accepts and stores %s', reduceMemory => {
    expect(mergeSettings({}, { reduceMemory }).reduceMemory).toBe(reduceMemory);
  });
  it.each(['true', 1, null])('rejects %s, and drops it from stored settings', reduceMemory => {
    expect(() => validateSettings({ reduceMemory })).toThrow('Reduce memory');
    expect(sanitizeStoredSettings({ theme: 'rgb-dark', reduceMemory })).toEqual({ theme: 'rgb-dark' });
  });
});

describe('validateSettings', () => {
  it('rejects non-objects', () => {
    expect(() => validateSettings(null)).toThrow('Invalid settings object');
    expect(() => validateSettings('fast')).toThrow('Invalid settings object');
  });

  it('accepts settings without a refresh interval', () => {
    expect(() => validateSettings({ theme: 'rgb-dark' })).not.toThrow();
  });

  it('accepts the bounds', () => {
    expect(() => validateSettings({ metricsRefreshInterval: MIN_REFRESH_INTERVAL })).not.toThrow();
    expect(() => validateSettings({ metricsRefreshInterval: MAX_REFRESH_INTERVAL })).not.toThrow();
  });

  it.each([MIN_REFRESH_INTERVAL - 1, MAX_REFRESH_INTERVAL + 1, 1500.5, '6000', NaN, null])(
    'rejects a refresh interval of %s',
    value => {
      expect(() => validateSettings({ metricsRefreshInterval: value })).toThrow('Refresh interval');
    }
  );
});
