// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SettingsModal } from '../src/components/ConfigModal/SettingsModal.jsx';

const config = vi.hoisted(() => ({ settings: {}, saveSettings: vi.fn() }));
vi.mock('../src/contexts/ConfigContext', () => ({ useConfig: () => config }));
vi.mock('../src/hooks/useUpdater', () => ({ useUpdater: () => ({ status: null }) }));
vi.mock('../src/components/ConfigModal/UsageSettings', () => ({ UsageSettings: () => null }));

afterEach(cleanup);

function openPerformance(settings) {
  config.settings = settings;
  config.saveSettings = vi.fn().mockResolvedValue({ success: true });
  const onClose = vi.fn();
  render(<SettingsModal isOpen onClose={onClose} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Performance' }));
  return { onClose, toggle: screen.getByRole('checkbox', { name: 'Reduce memory use' }) };
}

describe('reduce memory setting', () => {
  it('is off by default and saved when turned on', async () => {
    const { onClose, toggle } = openPerformance({});
    expect(toggle.checked).toBe(false);
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(config.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ reduceMemory: true }));
  });

  it('shows the saved value and can be turned back off', () => {
    const { toggle } = openPerformance({ reduceMemory: true });
    expect(toggle.checked).toBe(true);
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(config.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ reduceMemory: false }));
  });

  it('does not save when cancelled', () => {
    const { onClose, toggle } = openPerformance({});
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
    expect(config.saveSettings).not.toHaveBeenCalled();
  });
});
