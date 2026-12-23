import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { iconFileOf, iconNameFromUrl, isSafeIconName, isValidButtonId, resolveIconPath, unreferencedIcons }
  from '../electron/utils/icons.js';
import { iconUrl } from '../src/utils/icons.js';

describe('icon file names', () => {
  it('accepts the names uploads produce', () => {
    expect(isSafeIconName('button-0-1733400000000.png')).toBe(true);
    expect(isSafeIconName('button-11-1.svg')).toBe(true);
  });
  it.each(['../secret.txt', '..\\secret.txt', 'C:\\Windows\\win.ini', '/etc/passwd', 'a/b.png', '..', '.hidden',
    '', null, 42, 'icon.png\0.exe', 'x'.repeat(200)])('rejects %s', name => {
    expect(isSafeIconName(name)).toBe(false);
  });
  it('resolves only inside the icons folder', () => {
    const dir = path.join('C:', 'data', 'icons');
    expect(resolveIconPath(dir, 'button-1-2.png')).toBe(path.join(dir, 'button-1-2.png'));
    expect(() => resolveIconPath(dir, '../../config.json')).toThrow('Invalid icon file name');
  });
});

describe('button IDs', () => {
  it('accepts grid slot IDs only', () => {
    expect(isValidButtonId('button-0')).toBe(true);
    expect(isValidButtonId('button-99')).toBe(true);
    for (const id of ['button-', 'button-1/../x', '../button-1', 'Button-1', '', null]) {
      expect(isValidButtonId(id)).toBe(false);
    }
  });
});

describe('icon cleanup', () => {
  const buttons = {
    'button-0': { icon: { type: 'image', value: 'button-0-1.png' } },
    'button-1': { icon: { type: 'emoji', value: 'button-1-2.png' } },
    'button-2': { icon: { type: 'image', value: '../evil.png' } },
  };
  it('reads the image a button uses', () => {
    expect(iconFileOf(buttons['button-0'])).toBe('button-0-1.png');
    expect(iconFileOf(buttons['button-1'])).toBeNull();
    expect(iconFileOf(buttons['button-2'])).toBeNull();
    expect(iconFileOf(undefined)).toBeNull();
  });
  it('lists files no button references, never unsafe names', () => {
    expect(unreferencedIcons(['button-0-1.png', 'button-0-old.png', 'button-1-2.png', '..'], buttons))
      .toEqual(['button-0-old.png', 'button-1-2.png']);
    expect(unreferencedIcons(['a.png'], undefined)).toEqual(['a.png']);
  });
});

describe('sp-icon URLs', () => {
  it('round-trips names between renderer and main process', () => {
    expect(iconNameFromUrl(iconUrl('button-3-99.png'))).toBe('button-3-99.png');
  });
  it.each(['sp-icon://icons/..%2F..%2Fconfig.json', 'sp-icon://icons/a%5Cb.png', 'sp-icon://other/a.png',
    'file:///C:/icons/a.png', 'sp-icon://icons/%E0%A4%A', 'not a url'])('rejects %s', url => {
    expect(iconNameFromUrl(url)).toBeNull();
  });
});
