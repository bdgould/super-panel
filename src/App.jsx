import { useEffect, useState } from 'react';
import { ConfigProvider } from './contexts/ConfigContext';
import { MetricsProvider } from './contexts/MetricsContext';
import { UsageProvider } from './contexts/UsageContext';
import { TitleBar } from './components/TitleBar/TitleBar';
import { Dashboard } from './components/Dashboard/Dashboard';
import { SettingsModal } from './components/ConfigModal/SettingsModal';
import { useWindowState } from './hooks/useWindowState';
import './styles/global.css';

function App() {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const { isMaximized, isFullscreen } = useWindowState();

  // The dashboard sits below the title bar, which is hidden in fullscreen
  useEffect(() => {
    document.documentElement.style.setProperty('--titlebar-height', isFullscreen ? '0px' : '44px');
  }, [isFullscreen]);

  return (
    <ConfigProvider>
      <UsageProvider>
        <MetricsProvider>
          <TitleBar
            onOpenSettings={() => setIsSettingsOpen(true)}
            isMaximized={isMaximized}
            isFullscreen={isFullscreen}
          />
          <Dashboard />
          <SettingsModal
            isOpen={isSettingsOpen}
            onClose={() => setIsSettingsOpen(false)}
          />
        </MetricsProvider>
      </UsageProvider>
    </ConfigProvider>
  );
}

export default App;
