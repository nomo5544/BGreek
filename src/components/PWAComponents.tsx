import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWA';

const INSTALL_DISMISSED_KEY = 'bgreek_install_banner_dismissed_v1';

export const PWAFirstLoadBanner: React.FC = () => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(INSTALL_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (isInstalled || dismissed || !isInstallable) {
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
    const accepted = await install();
    if (accepted) {
      handleDismiss();
    }
  };

  return (
    <div className="mb-6 rounded-md border border-[#D6CEBE] bg-[#F7F4EE] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-[#1C1917]">
          Встановіть BGreek як застосунок
        </p>
        <p className="text-xs text-[#57534E] mt-0.5">
          Працюйте з грецьким текстом, словником Стронга та парсінгом офлайн безпосередньо з головного екрана.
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
  );
};

export const PWAInstallButton: React.FC<{ variant?: 'sidebar' | 'menu' }> = ({
  variant = 'menu',
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  if (isInstalled || !isInstallable) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => void install()}
      className={
        variant === 'menu'
          ? 'w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-md bg-[#1E3A8A] text-white hover:bg-[#172D6B] transition-colors cursor-pointer whitespace-nowrap'
          : 'w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-md border border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#F1EDE4] transition-colors cursor-pointer whitespace-nowrap'
      }
    >
      <Download className="w-3.5 h-3.5 shrink-0" />
      <span>Встановити застосунок</span>
    </button>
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
