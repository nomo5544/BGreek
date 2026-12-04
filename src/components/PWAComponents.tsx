import React, { useState } from 'react';
import { Download, Smartphone, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWA';

export const PWAInstallButton: React.FC<{ variant?: 'sidebar' | 'menu' }> = ({
  variant = 'sidebar',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'menu'
            ? 'w-full flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-md bg-[#1E3A8A] text-white hover:bg-[#172D6B] transition-colors cursor-pointer whitespace-nowrap'
            : 'w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-md bg-[#1E3A8A] text-white hover:bg-[#172D6B] transition-colors cursor-pointer whitespace-nowrap'
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Встановити застосунок</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-md border border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#F1EDE4] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span>Встановити на iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/40 p-4">
            <div className="w-full max-w-sm rounded-lg bg-[#FBF9F5] border border-[#E7E2D8] p-6 shadow-xl">
              <h3 className="font-display text-2xl font-semibold text-[#1C1917]">
                Встановлення на iPhone / iPad
              </h3>
              <ol className="mt-3 space-y-2 text-sm text-[#44403C] list-decimal list-inside">
                <li>
                  Натисніть кнопку <strong>Поділитися</strong> у нижній панелі Safari.
                </li>
                <li>
                  Прокрутіть вниз і оберіть <strong>На початковий екран</strong>.
                </li>
                <li>
                  Підтвердьте натиснувши <strong>Додати</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-md bg-[#1E3A8A] py-2 text-xs font-medium text-white hover:bg-[#172D6B] transition-colors cursor-pointer"
              >
                Закрити
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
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
