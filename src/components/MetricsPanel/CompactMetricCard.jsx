import { useLongPress } from '../../hooks/useLongPress';
import { clamp } from '../../utils/constants';
import styles from './MetricsPanel.module.css';

export function CompactMetricCard({ title, value, unit = '%', icon, color, onExpand, showProgress = true }) {
  const getColor = () => {
    if (color) return color;

    // Default color coding for percentages
    const numValue = parseFloat(value);
    if (isNaN(numValue)) return 'var(--color-accent-cyan)';
    if (numValue < 50) return 'var(--color-success)';
    if (numValue < 80) return 'var(--color-warning)';
    return 'var(--color-error)';
  };

  const longPressProps = useLongPress(onExpand, {
    duration: 800,
  });

  const displayColor = getColor();
  const percentage = clamp(parseFloat(value) || 0, 0, 100);

  return (
    <div
      className={styles.compactCard}
      {...longPressProps}
      style={{ '--card-color': displayColor }}
      role="button"
      tabIndex={0}
      aria-label={`${title}: ${value} ${unit}. Press and hold for details.`}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onExpand?.();
        }
      }}
    >
      {/* Icon */}
      <div className={styles.cardIcon}>{icon}</div>

      {/* Metric display */}
      <div className={styles.circularProgress}>
        {showProgress && <svg className={styles.progressRing} viewBox="0 0 120 120">
          {/* Background circle */}
          <circle
            className={styles.progressRingBg}
            cx="60"
            cy="60"
            r="52"
            fill="none"
            stroke="var(--color-bg-tertiary)"
            strokeWidth="8"
          />
          {/* Progress circle */}
          <circle
            className={styles.progressRingFill}
            cx="60"
            cy="60"
            r="52"
            fill="none"
            stroke={displayColor}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={`${(percentage / 100) * 326.73} 326.73`}
            transform="rotate(-90 60 60)"
          />
        </svg>}

        {/* Value in center */}
        <div className={styles.cardValue}>
          <span className={styles.valueNumber}>{value}</span>
          <span className={styles.valueUnit}>{unit}</span>
        </div>
      </div>

      {/* Label */}
      <div className={styles.cardLabel}>{title}</div>

      {/* Long press hint */}
      <div className={styles.pressHint}>Press & hold</div>
    </div>
  );
}
