import { useEffect, useState } from 'react';

const INITIAL_STATE = { isMaximized: false, isFullscreen: false, isMinimized: false };

// Window maximize/fullscreen state, pushed by the main process when it changes
export function useWindowState() {
  const [state, setState] = useState(INITIAL_STATE);

  useEffect(() => {
    const api = window.electron?.window;
    if (!api?.getState) return undefined;

    let active = true;
    let pushed = false;
    const unsubscribe = api.onState?.(next => {
      pushed = true;
      if (active) setState(next);
    });
    api.getState()
      .then(initial => {
        // A pushed update is newer than this initial read
        if (active && !pushed) setState(initial);
      })
      .catch(() => {});

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  return state;
}
