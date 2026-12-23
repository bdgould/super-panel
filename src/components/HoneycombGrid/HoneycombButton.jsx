import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useLongPress } from '../../hooks/useLongPress';
import { useConfig } from '../../contexts/ConfigContext';
import { ALL_ICONS } from '../IconPicker/iconPresets';
import { iconUrl } from '../../utils/icons';
import styles from './HoneycombGrid.module.css';

export function HoneycombButton({ buttonId, config, onConfigure }) {
  const { executeAction } = useConfig();
  const [isPressed, setIsPressed] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [failedImage, setFailedImage] = useState(null);

  const handlePress = async () => {
    if (!config || isExecuting) return;

    setIsExecuting(true);
    try {
      const result = await executeAction(config);
      if (!result.success) {
        console.error('Action failed:', result.error);
      }
    } catch (error) {
      console.error('Error executing action:', error);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleLongPress = () => {
    if (onConfigure) {
      onConfigure(buttonId, config);
    }
  };

  const longPressProps = useLongPress(handleLongPress, {
    onPress: handlePress,
    onPressStart: () => setIsPressed(true),
    onPressEnd: () => setIsPressed(false),
  });

  // Use default values if no config
  const label = config?.label || 'Empty';
  const icon = config?.icon || { type: 'emoji', value: '+' };
  const color = config?.color || 'var(--color-accent-cyan)';
  const isEmpty = !config;

  // Handle icon format - support both old (string) and new (object) formats
  const iconData = typeof icon === 'string'
    ? { type: 'emoji', value: icon }
    : icon;

  // Render icon based on type
  const renderIcon = () => {
    if (iconData.type === 'emoji') {
      return <span className={styles.buttonIcon}>{iconData.value}</span>;
    } else if (iconData.type === 'fontawesome') {
      const iconInfo = ALL_ICONS.find(i => i.name === iconData.value);
      if (iconInfo) {
        return <FontAwesomeIcon icon={iconInfo.icon} className={styles.buttonIcon} />;
      }
      // Fallback if icon not found
      return <span className={styles.buttonIcon}>⚡</span>;
    } else if (iconData.type === 'image' && iconData.value && failedImage !== iconData.value) {
      return (
        <img
          src={iconUrl(iconData.value)}
          alt=""
          className={styles.buttonIconImage}
          draggable="false"
          onError={() => setFailedImage(iconData.value)}
        />
      );
    }

    // Default fallback
    return <span className={styles.buttonIcon}>⚡</span>;
  };

  return (
    <button
      className={`${styles.honeycombButton} ${isPressed ? styles.pressed : ''} ${isEmpty ? styles.empty : ''} ${isExecuting ? styles.executing : ''}`}
      style={{ '--button-color': color }}
      {...longPressProps}
      // Pointer presses are handled by useLongPress. A click with detail 0
      // comes from the keyboard (Enter or Space): run the action, or open
      // configuration for an empty slot.
      onClick={event => {
        if (event.detail !== 0) return;
        if (isEmpty) handleLongPress();
        else handlePress();
      }}
      aria-label={isEmpty ? 'Configure button' : label}
    >
      <div className={styles.buttonContent}>
        {renderIcon()}
        <span className={styles.buttonLabel}>{label}</span>
      </div>
      {isExecuting && <div className={styles.spinner} />}
    </button>
  );
}
