import { useEffect, useState } from 'react';
import { getStoreStatus, StoreStatus } from '../utils/storeHours';

export function useStoreStatus(intervalMs = 30_000): StoreStatus {
  const [status, setStatus] = useState<StoreStatus>(() => getStoreStatus(new Date()));

  useEffect(() => {
    const update = () => setStatus(getStoreStatus(new Date()));
    const timer = window.setInterval(update, intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);

  return status;
}
