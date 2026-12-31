import { useCallback, useEffect, useState } from 'react';
import { isIOSUserAgent, isStandaloneDisplayMode } from '../utils/pwaLogic';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PWAWindow extends Window {
  __arconDeferredPrompt?: BeforeInstallPromptEvent | null;
}

type Listener = () => void;

let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
let globalIsInstalled = false;
let globalListenersAttached = false;
const subscribers = new Set<Listener>();

function notifySubscribers() {
  subscribers.forEach((fn) => fn());
}

function readStandaloneState(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaStandalone =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(display-mode: standalone)').matches
      : false;
  const navStandalone = (window.navigator as unknown as { standalone?: boolean })
    .standalone;
  return isStandaloneDisplayMode(mediaStandalone, navStandalone);
}

/**
 * Globally attaches beforeinstallprompt, appinstalled, and display-mode listeners once
 * so install prompts fired before opening the Admin Panel are never lost.
 */
export function initGlobalPWAListeners(): void {
  if (typeof window === 'undefined' || globalListenersAttached) return;
  globalListenersAttached = true;

  const pwaWin = window as PWAWindow;
  if (pwaWin.__arconDeferredPrompt) {
    globalDeferredPrompt = pwaWin.__arconDeferredPrompt;
  }
  globalIsInstalled = readStandaloneState();

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    const promptEvent = e as BeforeInstallPromptEvent;
    globalDeferredPrompt = promptEvent;
    pwaWin.__arconDeferredPrompt = promptEvent;
    notifySubscribers();
  });

  window.addEventListener('appinstalled', () => {
    globalIsInstalled = true;
    globalDeferredPrompt = null;
    pwaWin.__arconDeferredPrompt = null;
    notifySubscribers();
  });

  if (typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(display-mode: standalone)');
    const onDisplayModeChange = () => {
      if (readStandaloneState()) {
        globalIsInstalled = true;
        globalDeferredPrompt = null;
        pwaWin.__arconDeferredPrompt = null;
        notifySubscribers();
      }
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onDisplayModeChange);
    } else if (typeof mq.addListener === 'function') {
      mq.addListener(onDisplayModeChange);
    }
  }
}

export function usePWAInstall() {
  if (typeof window !== 'undefined') {
    initGlobalPWAListeners();
  }

  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(() => globalDeferredPrompt);
  const [isInstalled, setIsInstalled] = useState<boolean>(() =>
    typeof window !== 'undefined' ? globalIsInstalled || readStandaloneState() : false
  );
  const [isIOS, setIsIOS] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? isIOSUserAgent(
          window.navigator.userAgent,
          window.navigator.platform,
          window.navigator.maxTouchPoints
        )
      : false
  );

  useEffect(() => {
    initGlobalPWAListeners();

    const sync = () => {
      setDeferredPrompt(globalDeferredPrompt);
      setIsInstalled(globalIsInstalled || readStandaloneState());
    };

    setIsIOS(
      isIOSUserAgent(
        window.navigator.userAgent,
        window.navigator.platform,
        window.navigator.maxTouchPoints
      )
    );
    sync();

    subscribers.add(sync);
    return () => {
      subscribers.delete(sync);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    const promptEvent = globalDeferredPrompt ?? deferredPrompt;
    if (!promptEvent) return false;
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      globalDeferredPrompt = null;
      (window as PWAWindow).__arconDeferredPrompt = null;
      if (outcome === 'accepted') {
        globalIsInstalled = true;
        notifySubscribers();
        return true;
      }
      notifySubscribers();
      return false;
    } catch {
      globalDeferredPrompt = null;
      (window as PWAWindow).__arconDeferredPrompt = null;
      notifySubscribers();
      return false;
    }
  }, [deferredPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}
