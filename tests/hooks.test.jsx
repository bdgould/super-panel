// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { useLongPress } from '../src/hooks/useLongPress.js';
import { useModal } from '../src/hooks/useModal.js';
import { useSwipe } from '../src/hooks/useSwipe.js';

afterEach(() => { cleanup(); vi.useRealTimers(); });

const pointer = (overrides = {}) => ({
  pointerId: 1, isPrimary: true, pointerType: 'touch', button: 0, clientX: 100, clientY: 100,
  preventDefault: vi.fn(), ...overrides,
});

function setup(duration = 800) {
  const calls = { long: vi.fn(), press: vi.fn(), start: vi.fn(), end: vi.fn() };
  const { result } = renderHook(() => useLongPress(calls.long, {
    duration, onPress: calls.press, onPressStart: calls.start, onPressEnd: calls.end,
  }));
  return { calls, props: () => result.current };
}

describe('useLongPress', () => {
  it('a quick tap presses once and ends the press', () => {
    vi.useFakeTimers();
    const { calls, props } = setup();
    act(() => props().onPointerDown(pointer()));
    act(() => { vi.advanceTimersByTime(200); props().onPointerUp(pointer()); });
    expect(calls.press).toHaveBeenCalledOnce();
    expect(calls.long).not.toHaveBeenCalled();
    expect(calls.start).toHaveBeenCalledOnce();
    expect(calls.end).toHaveBeenCalledOnce();
  });

  it('holding fires the long press and not the tap', () => {
    vi.useFakeTimers();
    const { calls, props } = setup();
    act(() => props().onPointerDown(pointer()));
    act(() => vi.advanceTimersByTime(800));
    expect(calls.long).toHaveBeenCalledOnce();
    act(() => props().onPointerUp(pointer()));
    expect(calls.press).not.toHaveBeenCalled();
    expect(calls.end).toHaveBeenCalledOnce();
  });

  it.each(['onPointerLeave', 'onPointerCancel'])('%s ends the press without firing anything', handler => {
    vi.useFakeTimers();
    const { calls, props } = setup();
    act(() => props().onPointerDown(pointer({ pointerType: 'mouse' })));
    act(() => props()[handler](pointer({ pointerType: 'mouse' })));
    act(() => vi.advanceTimersByTime(1000));
    act(() => props().onPointerUp(pointer({ pointerType: 'mouse' })));
    expect(calls.end).toHaveBeenCalledOnce(); // pressed styling is cleared
    expect(calls.press).not.toHaveBeenCalled();
    expect(calls.long).not.toHaveBeenCalled();
  });

  it('moving more than 10px cancels the press and ends it', () => {
    vi.useFakeTimers();
    const { calls, props } = setup();
    act(() => props().onPointerDown(pointer()));
    act(() => props().onPointerMove(pointer({ clientX: 105 })));
    expect(calls.end).not.toHaveBeenCalled();
    act(() => props().onPointerMove(pointer({ clientX: 130 })));
    expect(calls.end).toHaveBeenCalledOnce();
    act(() => { vi.advanceTimersByTime(1000); props().onPointerUp(pointer()); });
    expect(calls.press).not.toHaveBeenCalled();
    expect(calls.long).not.toHaveBeenCalled();
  });

  it('ignores secondary buttons, extra fingers, and other pointers', () => {
    const { calls, props } = setup();
    act(() => props().onPointerDown(pointer({ pointerType: 'mouse', button: 2 })));
    act(() => props().onPointerDown(pointer({ isPrimary: false })));
    expect(calls.start).not.toHaveBeenCalled();
    act(() => props().onPointerDown(pointer({ pointerId: 7 })));
    act(() => props().onPointerUp(pointer({ pointerId: 8 })));
    expect(calls.press).not.toHaveBeenCalled();
    act(() => props().onPointerUp(pointer({ pointerId: 7 })));
    expect(calls.press).toHaveBeenCalledOnce();
  });

  it('suppresses the context menu a held finger raises', () => {
    const { props } = setup();
    const event = { preventDefault: vi.fn() };
    props().onContextMenu(event);
    expect(event.preventDefault).toHaveBeenCalled();
  });

  it('does not fire after unmounting', () => {
    vi.useFakeTimers();
    const onLongPress = vi.fn();
    const { result, unmount } = renderHook(() => useLongPress(onLongPress));
    act(() => result.current.onPointerDown(pointer()));
    unmount();
    vi.advanceTimersByTime(2000);
    expect(onLongPress).not.toHaveBeenCalled();
  });
});

function ModalHarness({ onClose }) {
  const [open, setOpen] = useState(false);
  const close = () => { onClose(); setOpen(false); };
  const dialogProps = useModal(open, close);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Open</button>
      {open && (
        <div {...dialogProps} aria-label="Test dialog">
          <button type="button">First</button>
          <button type="button">Last</button>
        </div>
      )}
    </>
  );
}

describe('useModal', () => {
  it('focuses the dialog, closes on Escape, and returns focus', () => {
    const onClose = vi.fn();
    render(<ModalHarness onClose={onClose} />);
    const opener = screen.getByRole('button', { name: 'Open' });
    opener.focus();
    fireEvent.click(opener);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveProperty('ariaModal', 'true');
    expect(document.activeElement).toBe(dialog);
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
});

describe('useSwipe', () => {
  const touch = (x, y = 0) => ({ touches: [{ clientX: x, clientY: y }] });

  it('detects a fast horizontal swipe and ignores gestures the caller rejects', () => {
    vi.useFakeTimers();
    const onSwipeLeft = vi.fn();
    let ignore = false;
    const { result } = renderHook(() => useSwipe({ onSwipeLeft, shouldIgnore: () => ignore }));
    const swipe = () => {
      result.current.onTouchStart(touch(300));
      vi.advanceTimersByTime(100);
      result.current.onTouchMove(touch(150));
      result.current.onTouchEnd();
    };
    swipe();
    expect(onSwipeLeft).toHaveBeenCalledOnce();
    ignore = true;
    swipe();
    expect(onSwipeLeft).toHaveBeenCalledOnce();
  });

  it('treats a tap without movement as no swipe', () => {
    const onSwipeLeft = vi.fn();
    const onSwipeRight = vi.fn();
    const { result } = renderHook(() => useSwipe({ onSwipeLeft, onSwipeRight }));
    result.current.onTouchStart(touch(300));
    result.current.onTouchEnd();
    expect(onSwipeLeft).not.toHaveBeenCalled();
    expect(onSwipeRight).not.toHaveBeenCalled();
  });
});
