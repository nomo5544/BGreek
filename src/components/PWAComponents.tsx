import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWA';

const INSTALL_DISMISSED_KEY = 'bgreek_install_banner_dismissed_v1';

const InstallGuideModal: React.FC<{
  isIOS: boolean;
  onClose: () => void;
}> = ({ isIOS, onClose }) => (
  <div
    onClick={onClose}
    className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/40 p-4"
  >
    <div
      role="dialog"
      aria-modal="true"
      onClick={(e) => e.stopPropagation()}
      className="relative w-full max-w-sm rounded-lg bg-[#FBF9F5] border border-[#D6CEBE] p-6 shadow-xl"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Закрити підказку встановлення"
        className="absolute right-3 top-3 p-1 text-[#78716C] hover:text-[#1C1917] rounded cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>

      <h3 className="font-display text-2xl font-semibold text-[#1C1917] pr-6">
        {isIOS ? 'Встановлення на iPhone / iPad' : 'Встановлення застосунку'}
      </h3>

      {isIOS ? (
        <ol className="mt-3 space-y-2 text-sm text-[#44403C] list-decimal list-inside leading-relaxed">
          <li>
            Натисніть кнопку <strong>Поділитися</strong> у нижній панелі Safari.
          </li>
          <li>
            Прокрутіть вниз і оберіть <strong>На початковий екран</strong>.
          </li>
          <li>
            Підтвердьте, натиснувши <strong>Додати</strong>.
          </li>
        </ol>
      ) : (
        <ol className="mt-3 space-y-2 text-sm text-[#44403C] list-decimal list-inside leading-relaxed">
          <li>
            Відкрийте меню браузера (<strong>⋮</strong> або <strong>⋯</strong>) або значок встановлення в адресному рядку.
          </li>
          <li>
            Оберіть <strong>«Встановити застосунок BGreek»</strong> або <strong>«Додати на головний екран»</strong>.
          </li>
          <li>
            Після встановлення програма працюватиме автономно без підключення до мережі.
          </li>
        </ol>
      )}

      <button
        type="button"
        onClick={onClose}
        className="mt-5 w-full rounded-md bg-[#1E3A8A] py-2 text-xs font-medium text-white hover:bg-[#172D6B] transition-colors cursor-pointer"
      >
        Зрозуміло
      </button>
    </div>
  </div>
);

export const PWAFirstLoadBanner: React.FC = () => {
  const { isInstalled, isIOS, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(INSTALL_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled || dismissed) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage error
    }
  };

  const handleInstallClick = async () => {
    const result = await install();
    if (result === 'accepted') {
      handleDismiss();
      return;
    }
    if (result === 'unavailable') {
      setShowGuide(true);
    }
  };

  return (
    <>
      <div className="mb-6 rounded-md border border-[#D6CEBE] bg-[#F7F4EE] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#1C1917]">
            Встановіть BGreek на свій пристрій
          </p>
          <p className="text-xs text-[#57534E] mt-0.5">
            Працюйте з грецьким текстом, словником Стронга та парсінгом офлайн у будь-який час.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleInstallClick}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-[#1E3A8A] text-white hover:bg-[#172D6B] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Встановити застосунок</span>
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Приховати пропозицію встановлення"
            className="p-1.5 text-[#78716C] hover:text-[#1C1917] rounded-md hover:bg-[#EBE6DF] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showGuide && (
        <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />
      )}
    </>
  );
};

export const PWAInstallButton: React.FC<{ variant?: 'sidebar' | 'menu' }> = ({
  variant = 'sidebar',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      const result = await install();
      if (result === 'unavailable') {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        className={
          variant === 'menu'
            ? 'w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-md bg-[#1E3A8A] text-white hover:bg-[#172D6B] transition-colors cursor-pointer whitespace-nowrap'
            : 'w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-md border border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#F1EDE4] transition-colors cursor-pointer whitespace-nowrap'
        }
      >
        {isIOS && !isInstallable ? (
          <>
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            <span>Встановити застосунок</span>
          </>
        ) : (
          <>
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Встановити застосунок</span>
          </>
        )}
      </button>

      {showGuide && (
        <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-md bg-[#78350F] px-3 py-2 text-xs font-medium text-[#FBF9F5] shadow-md"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Офлайн-режим — текст і словник доступні з кешу</span>
    </div>
  );
};
