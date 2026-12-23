import { useUpdater } from '../../hooks/useUpdater';
import styles from './TitleBar.module.css';

// isMaximized and isFullscreen come from useWindowState in App
export function TitleBar({ onOpenSettings, isMaximized = false, isFullscreen = false }) {
  const { status: update, install: installUpdate } = useUpdater();

  const handleMinimize = () => {
    window.electron?.window?.minimize();
  };

  const handleMaximize = () => {
    window.electron?.window?.maximize();
  };

  const handleFullscreen = () => {
    window.electron?.window?.toggleFullscreen();
  };

  const handleClose = () => {
    window.electron?.window?.close();
  };

  // Double-click title bar to maximize (standard behavior)
  const handleDoubleClick = () => {
    handleMaximize();
  };

  // In fullscreen the title bar is hidden. F11 leaves fullscreen, but a
  // touchscreen has no keyboard, so offer a small button instead.
  if (isFullscreen) {
    return (
      <button
        type="button"
        className={styles.exitFullscreenButton}
        onClick={handleFullscreen}
        aria-label="Exit fullscreen"
        title="Exit fullscreen (F11)"
      >
        <svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true">
          <path
            d="M4 0 L4 4 L0 4 L0 2.5 L2.5 2.5 L2.5 0 Z M8 0 L9.5 0 L9.5 2.5 L12 2.5 L12 4 L8 4 Z M0 8 L4 8 L4 12 L2.5 12 L2.5 9.5 L0 9.5 Z M8 8 L12 8 L12 9.5 L9.5 9.5 L9.5 12 L8 12 Z"
            fill="currentColor"
          />
        </svg>
      </button>
    );
  }

  return (
    <div className={styles.titleBar}>
      {/* App Title */}
      <div className={styles.titleSection}>
        <span className={styles.appIcon}>⚡</span>
        <span className={styles.appTitle}>SuperPanel</span>
        {update?.currentVersion && (
          <span className={styles.appVersion}>v{update.currentVersion}</span>
        )}
      </div>

      {/* Draggable Region */}
      <div
        className={styles.dragRegion}
        onDoubleClick={handleDoubleClick}
      />

      {/* Shown once an update has downloaded; it also installs on next quit */}
      {update?.status === 'downloaded' && (
        <button
          className={styles.updateButton}
          onClick={installUpdate}
          title={`Restart to install version ${update.version}`}
        >
          Restart to update
        </button>
      )}

      {/* Settings Button */}
      {onOpenSettings && (
        <button
          className={styles.settingsButton}
          onClick={onOpenSettings}
          aria-label="Settings"
          title="Settings"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="3" />
            <path d="M12 1v6m0 6v6M5.64 5.64l4.24 4.24m4.24 4.24l4.24 4.24M1 12h6m6 0h6M5.64 18.36l4.24-4.24m4.24-4.24l4.24-4.24" />
          </svg>
        </button>
      )}

      {/* Window Controls */}
      <div className={styles.controls}>
        <button
          className={`${styles.controlButton} ${styles.minimize}`}
          onClick={handleMinimize}
          aria-label="Minimize"
          title="Minimize"
        >
          <svg width="12" height="12" viewBox="0 0 12 12">
            <rect x="0" y="5" width="12" height="2" fill="currentColor" />
          </svg>
        </button>

        <button
          className={`${styles.controlButton} ${styles.maximize}`}
          onClick={handleMaximize}
          aria-label={isMaximized ? 'Restore' : 'Maximize'}
          title={isMaximized ? 'Restore' : 'Maximize'}
        >
          {isMaximized ? (
            <svg width="12" height="12" viewBox="0 0 12 12">
              <rect x="2" y="0" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <rect x="0" y="2" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          ) : (
            <svg width="12" height="12" viewBox="0 0 12 12">
              <rect x="0" y="0" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          )}
        </button>

        <button
          className={`${styles.controlButton} ${styles.fullscreen}`}
          onClick={handleFullscreen}
          aria-label="Fullscreen"
          title="Fullscreen (F11)"
        >
          <svg width="12" height="12" viewBox="0 0 12 12">
            <path
              d="M0 0 L4 0 L4 1.5 L1.5 1.5 L1.5 4 L0 4 Z M12 0 L12 4 L10.5 4 L10.5 1.5 L8 1.5 L8 0 Z M0 12 L0 8 L1.5 8 L1.5 10.5 L4 10.5 L4 12 Z M12 12 L8 12 L8 10.5 L10.5 10.5 L10.5 8 L12 8 Z"
              fill="currentColor"
            />
          </svg>
        </button>

        <button
          className={`${styles.controlButton} ${styles.close}`}
          onClick={handleClose}
          aria-label="Close"
          title="Close"
        >
          <svg width="12" height="12" viewBox="0 0 12 12">
            <path
              d="M0.5 0.5 L11.5 11.5 M11.5 0.5 L0.5 11.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}
