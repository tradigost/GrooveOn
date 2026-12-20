import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Share } from '@capacitor/share';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { STAGE_STATUS_BAR_COLOR } from '../theme/tokens';
import { getStoredLocale, translate, type Locale } from '../i18n';
import { extractInviteCodeFromUrl } from '../utils/mobileLinks';

export type HapticKind = 'light' | 'medium' | 'heavy' | 'success' | 'warning';

export function isNativeMobile(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function initNativeShell(callbacks: {
  onDeepLinkInvite: (code: string) => void;
  onHardwareBack: () => boolean;
}): () => void {
  if (!isNativeMobile()) {
    return () => {};
  }

  let disposed = false;
  const handles: PluginListenerHandle[] = [];

  // Configure dark status bar & hide splash screen once React has mounted
  void (async () => {
    try {
      await StatusBar.setStyle({ style: Style.Dark });
      if (Capacitor.getPlatform() === 'android') {
        await StatusBar.setBackgroundColor({ color: STAGE_STATUS_BAR_COLOR });
      }
    } catch {
      // StatusBar customization may be unsupported on some Android 15 edge-to-edge configs
    }

    try {
      await SplashScreen.hide();
    } catch {
      // Ignore if already hidden
    }

    try {
      const launch = await CapApp.getLaunchUrl();
      if (!disposed && launch?.url) {
        const code = extractInviteCodeFromUrl(launch.url);
        if (code) {
          callbacks.onDeepLinkInvite(code);
        }
      }
    } catch {
      // Ignore launch URL lookup failure
    }
  })();

  void CapApp.addListener('appUrlOpen', ({ url }) => {
    if (disposed || !url) return;
    const code = extractInviteCodeFromUrl(url);
    if (code) {
      callbacks.onDeepLinkInvite(code);
    }
  }).then((handle) => {
    if (disposed) {
      void handle.remove();
    } else {
      handles.push(handle);
    }
  });

  void CapApp.addListener('backButton', ({ canGoBack }) => {
    if (disposed) return;
    const handled = callbacks.onHardwareBack();
    if (!handled && !canGoBack) {
      void CapApp.exitApp();
    }
  }).then((handle) => {
    if (disposed) {
      void handle.remove();
    } else {
      handles.push(handle);
    }
  });

  return () => {
    disposed = true;
    for (const handle of handles) {
      void handle.remove();
    }
    handles.length = 0;
  };
}

export async function triggerHaptic(kind: HapticKind = 'light'): Promise<void> {
  if (isNativeMobile()) {
    try {
      if (kind === 'success') {
        await Haptics.notification({ type: NotificationType.Success });
      } else if (kind === 'warning') {
        await Haptics.notification({ type: NotificationType.Warning });
      } else if (kind === 'heavy') {
        await Haptics.impact({ style: ImpactStyle.Heavy });
      } else if (kind === 'medium') {
        await Haptics.impact({ style: ImpactStyle.Medium });
      } else {
        await Haptics.impact({ style: ImpactStyle.Light });
      }
      return;
    } catch {
      // Ignore haptic failures on devices without vibration motor
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      const durationMs =
        kind === 'warning' ? 35 : kind === 'heavy' ? 28 : kind === 'medium' ? 18 : 10;
      navigator.vibrate(durationMs);
    } catch {
      // Ignore browser vibrate errors
    }
  }
}

export async function shareInviteContent(payload: {
  title: string;
  text: string;
  url: string;
}): Promise<boolean> {
  if (isNativeMobile()) {
    try {
      await Share.share({
        title: payload.title,
        text: payload.text,
        url: payload.url,
        dialogTitle: payload.title,
      });
      return true;
    } catch {
      return false;
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: payload.title,
        text: payload.text,
        url: payload.url,
      });
      return true;
    } catch {
      return false;
    }
  }

  return false;
}

type WebWakeLockSentinel = {
  released?: boolean;
  release: () => Promise<void>;
  addEventListener?: (event: string, listener: () => void) => void;
};

export interface WakeLockAcquireResult {
  active: boolean;
  warning: string;
}

let sharedWebSentinel: WebWakeLockSentinel | null = null;

export async function acquireScreenWakeLock(locale?: Locale): Promise<WakeLockAcquireResult> {
  const activeLocale = locale ?? getStoredLocale();

  if (isNativeMobile()) {
    try {
      await KeepAwake.keepAwake();
      return { active: true, warning: '' };
    } catch {
      return {
        active: false,
        warning: translate(activeLocale, 'wakeLock.nativeFailed'),
      };
    }
  }

  try {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WebWakeLockSentinel> };
    };
    if (nav.wakeLock) {
      if (sharedWebSentinel && !sharedWebSentinel.released) {
        return { active: true, warning: '' };
      }
      sharedWebSentinel = await nav.wakeLock.request('screen');
      return { active: true, warning: '' };
    }
    return {
      active: true,
      warning: translate(activeLocale, 'wakeLock.unsupported'),
    };
  } catch {
    return {
      active: false,
      warning: translate(activeLocale, 'wakeLock.acquireFailed'),
    };
  }
}

export async function releaseScreenWakeLock(): Promise<void> {
  if (isNativeMobile()) {
    try {
      await KeepAwake.allowSleep();
    } catch {
      // Ignore release errors
    }
    return;
  }

  if (sharedWebSentinel) {
    try {
      await sharedWebSentinel.release();
    } catch {
      // Ignore release errors
    } finally {
      sharedWebSentinel = null;
    }
  }
}

export function createWakeLockManager(locale?: Locale) {
  let wantActive = false;
  let sentinel: WebWakeLockSentinel | null = null;
  let listenerAttached = false;
  const resolveLocale = (): Locale => locale ?? getStoredLocale();

  const requestWebLock = async (): Promise<WakeLockAcquireResult> => {
    const activeLocale = resolveLocale();
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<WebWakeLockSentinel> };
      };
      if (nav.wakeLock) {
        sentinel = await nav.wakeLock.request('screen');
        return { active: true, warning: '' };
      }
      return {
        active: true,
        warning: translate(activeLocale, 'wakeLock.unsupported'),
      };
    } catch {
      return {
        active: false,
        warning: translate(activeLocale, 'wakeLock.acquireFailed'),
      };
    }
  };

  const handleVisibilityChange = () => {
    if (!wantActive || typeof document === 'undefined') return;
    if (document.visibilityState === 'visible') {
      if (isNativeMobile()) {
        void KeepAwake.keepAwake();
      } else if (!sentinel || sentinel.released) {
        void requestWebLock();
      }
    }
  };

  const attachVisibilityListener = () => {
    if (listenerAttached || typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', handleVisibilityChange);
    listenerAttached = true;
  };

  const detachVisibilityListener = () => {
    if (!listenerAttached || typeof document === 'undefined') return;
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    listenerAttached = false;
  };

  return {
    async acquire(): Promise<WakeLockAcquireResult> {
      wantActive = true;
      attachVisibilityListener();

      if (isNativeMobile()) {
        try {
          await KeepAwake.keepAwake();
          return { active: true, warning: '' };
        } catch {
          wantActive = false;
          detachVisibilityListener();
          return {
            active: false,
            warning: translate(resolveLocale(), 'wakeLock.acquireFailed'),
          };
        }
      }

      const result = await requestWebLock();
      if (!result.active) {
        wantActive = false;
        detachVisibilityListener();
      }
      return result;
    },

    async release(): Promise<void> {
      wantActive = false;
      detachVisibilityListener();

      if (isNativeMobile()) {
        try {
          await KeepAwake.allowSleep();
        } catch {
          // Ignore sleep errors
        }
        return;
      }

      if (sentinel) {
        try {
          await sentinel.release();
        } catch {
          // Ignore release errors
        } finally {
          sentinel = null;
        }
      }
    },

    isActive(): boolean {
      return wantActive;
    },
  };
}
