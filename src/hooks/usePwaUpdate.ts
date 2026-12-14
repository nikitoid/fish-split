import { useRegisterSW } from 'virtual:pwa-register/react';

export interface UsePwaUpdateResult {
  needRefresh: boolean;
  offlineReady: boolean;
  updateServiceWorker: () => Promise<void>;
  dismissUpdate: () => void;
}

/** Manages Service Worker update availability and reload trigger via vite-plugin-pwa. */
export function usePwaUpdate(): UsePwaUpdateResult {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady],
    updateServiceWorker,
  } = useRegisterSW();

  const handleUpdate = async () => {
    await updateServiceWorker(true);
  };

  const dismissUpdate = () => {
    setNeedRefresh(false);
  };

  return {
    needRefresh,
    offlineReady,
    updateServiceWorker: handleUpdate,
    dismissUpdate,
  };
}
