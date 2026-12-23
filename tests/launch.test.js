import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { launchApp } from '../electron/utils/launch.js';

// A fake child_process.spawn whose child reports 'spawn' or 'error' on the next tick
function fakeSpawn(outcome = 'spawn') {
  const child = new EventEmitter();
  child.unref = vi.fn();
  const spawn = vi.fn(() => {
    setImmediate(() => {
      if (outcome === 'spawn') child.emit('spawn');
      else child.emit('error', Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' }));
    });
    return child;
  });
  return { spawn, child };
}

describe('launchApp', () => {
  it('starts an executable detached and returns without waiting for it to exit', async () => {
    const { spawn, child } = fakeSpawn();
    await launchApp('C:\\Apps\\tool.exe', ['--flag', 'a value'], { spawn, openPath: vi.fn() });
    expect(spawn).toHaveBeenCalledWith('C:\\Apps\\tool.exe', ['--flag', 'a value'],
      expect.objectContaining({ detached: true, stdio: 'ignore', shell: false }));
    expect(child.unref).toHaveBeenCalledOnce();
  });

  it('passes arguments verbatim, without a shell', async () => {
    const { spawn } = fakeSpawn();
    await launchApp('C:\\Apps\\tool.EXE', ['"quoted" & calc'], { spawn, openPath: vi.fn() });
    expect(spawn.mock.calls[0][1]).toEqual(['"quoted" & calc']);
    expect(spawn.mock.calls[0][2].shell).toBe(false);
  });

  it('reports a missing executable', async () => {
    const { spawn } = fakeSpawn('error');
    await expect(launchApp('C:\\Missing\\nope.exe', [], { spawn, openPath: vi.fn() })).rejects.toThrow('ENOENT');
  });

  it('opens shortcuts, scripts, and documents with the shell handler', async () => {
    const openPath = vi.fn().mockResolvedValue('');
    const { spawn } = fakeSpawn();
    await launchApp('C:\\Users\\me\\Desktop\\Game.lnk', [], { spawn, openPath });
    expect(openPath).toHaveBeenCalledWith('C:\\Users\\me\\Desktop\\Game.lnk');
    expect(spawn).not.toHaveBeenCalled();
  });

  it('surfaces the shell handler error message', async () => {
    const openPath = vi.fn().mockResolvedValue('Failed to open path');
    await expect(launchApp('C:\\missing.txt', [], { spawn: vi.fn(), openPath })).rejects.toThrow('Failed to open path');
  });

  it('rejects arguments for targets that cannot take them', async () => {
    const openPath = vi.fn();
    await expect(launchApp('C:\\scripts\\run.bat', ['x'], { spawn: vi.fn(), openPath }))
      .rejects.toThrow('Arguments are supported only for .exe');
    expect(openPath).not.toHaveBeenCalled();
  });

  it.each([null, '', 42])('rejects an invalid path: %s', async appPath => {
    await expect(launchApp(appPath, [], { spawn: vi.fn(), openPath: vi.fn() })).rejects.toThrow('Invalid application path');
  });

  it('rejects non-string arguments', async () => {
    await expect(launchApp('C:\\a.exe', [1], { spawn: vi.fn(), openPath: vi.fn() })).rejects.toThrow('Invalid arguments');
  });
});
