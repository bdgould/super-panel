import { useRef, useCallback, useEffect } from 'react';
import { LONG_PRESS_DURATION } from '../utils/constants';

// Movement (px) that turns a press into a drag or swipe and cancels it
const MOVE_TOLERANCE = 10;

/**
 * Detects tap and press-and-hold with Pointer Events, so touch, pen, and mouse
 * share one code path. (Separate touch and mouse handlers fired twice on touch
 * screens, because Chromium follows a tap with compatibility mouse events.)
 *
 * Every press that starts also ends: onPressEnd runs on release, cancel,
 * pointer leave, and when movement cancels the press, so pressed styling can
 * never get stuck.
 *
 * @param {Function} onLongPress - Called once the press has been held for `duration`
 * @param {Object} options
 * @param {number} options.duration - Hold time in ms (default: LONG_PRESS_DURATION)
 * @param {Function} options.onPress - Called on release if the hold time was not reached
 * @param {Function} options.onPressStart - Called when a press starts
 * @param {Function} options.onPressEnd - Called whenever a press ends, for any reason
 * @returns Props to spread on the element
 */
export function useLongPress(onLongPress, options = {}) {
  const { duration = LONG_PRESS_DURATION } = options;

  // Latest callbacks, so a timer started on an older render never calls a stale one
  const callbacks = useRef({});
  callbacks.current = {
    onLongPress,
    onPress: options.onPress,
    onPressStart: options.onPressStart,
    onPressEnd: options.onPressEnd,
  };

  const timerRef = useRef(null);
  const pointerRef = useRef(null); // id of the pointer pressing, or null
  const longPressedRef = useRef(false);
  const startRef = useRef({ x: 0, y: 0 });

  const clearTimer = useCallback(() => {
    clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  // Ends the active press. `completed` is true only for a normal release.
  const finish = useCallback((event, completed) => {
    if (pointerRef.current === null) return;
    pointerRef.current = null;
    clearTimer();
    callbacks.current.onPressEnd?.(event);
    if (completed && !longPressedRef.current) callbacks.current.onPress?.(event);
  }, [clearTimer]);

  const onPointerDown = useCallback((event) => {
    if (!event.isPrimary || pointerRef.current !== null) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    pointerRef.current = event.pointerId;
    longPressedRef.current = false;
    startRef.current = { x: event.clientX, y: event.clientY };
    callbacks.current.onPressStart?.(event);

    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      longPressedRef.current = true;
      callbacks.current.onLongPress?.(event);
    }, duration);
  }, [duration]);

  const onPointerUp = useCallback((event) => {
    if (event.pointerId === pointerRef.current) finish(event, true);
  }, [finish]);

  const onPointerCancel = useCallback((event) => {
    if (event.pointerId === pointerRef.current) finish(event, false);
  }, [finish]);

  const onPointerMove = useCallback((event) => {
    if (event.pointerId !== pointerRef.current) return;
    const dx = Math.abs(event.clientX - startRef.current.x);
    const dy = Math.abs(event.clientY - startRef.current.y);
    if (dx > MOVE_TOLERANCE || dy > MOVE_TOLERANCE) finish(event, false);
  }, [finish]);

  // Holding a finger down also raises contextmenu; it is not wanted here
  const onContextMenu = useCallback((event) => event.preventDefault(), []);

  // Don't fire a long press after the component is gone
  useEffect(() => clearTimer, [clearTimer]);

  return {
    onPointerDown,
    onPointerUp,
    onPointerCancel,
    onPointerLeave: onPointerCancel,
    onPointerMove,
    onContextMenu,
  };
}
