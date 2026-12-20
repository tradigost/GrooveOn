import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Locale } from './types';
import { tr, type TranslationKey } from './tr';
import { en } from './en';

export type { Locale } from './types';
export type { TranslationKey } from './tr';
export { tr } from './tr';
export { en } from './en';
export * from './domain';

export const LOCALE_STORAGE_KEY = 'grooveon_locale_v1';

const DICTIONARIES: Record<Locale, Record<TranslationKey, string>> = {
  tr,
  en,
};

export function isLocale(value: unknown): value is Locale {
  return value === 'tr' || value === 'en';
}

function readQueryLang(): Locale | null {
  if (typeof window === 'undefined' || !window.location?.search) return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('lang')?.trim().toLowerCase();
    return isLocale(raw) ? raw : null;
  } catch {
    return null;
  }
}

function readPersistedLocale(): Locale | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
    return isLocale(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function detectInitialLocale(): Locale {
  const fromQuery = readQueryLang();
  if (fromQuery) return fromQuery;

  const fromStorage = readPersistedLocale();
  if (fromStorage) return fromStorage;

  if (typeof window === 'undefined' && typeof navigator === 'undefined') {
    return 'tr';
  }

  if (typeof navigator !== 'undefined') {
    const candidates: string[] = [];
    if (Array.isArray(navigator.languages)) {
      for (const lang of navigator.languages) {
        if (typeof lang === 'string' && lang.trim()) {
          candidates.push(lang.trim());
        }
      }
    }
    if (typeof navigator.language === 'string' && navigator.language.trim()) {
      candidates.push(navigator.language.trim());
    }
    if (candidates.length > 0) {
      return /^tr(?:[-_]|$)/i.test(candidates[0]) ? 'tr' : 'en';
    }
  }

  return 'tr';
}

export function getStoredLocale(): Locale {
  return readQueryLang() ?? readPersistedLocale() ?? detectInitialLocale();
}

export function translate(
  locale: Locale,
  key: TranslationKey,
  params?: Record<string, string | number>,
): string {
  const dict = DICTIONARIES[locale] ?? tr;
  const template = dict[key] ?? tr[key] ?? key;
  if (!params) return template;

  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, token: string) => {
    if (Object.prototype.hasOwnProperty.call(params, token)) {
      return String(params[token]);
    }
    return match;
  });
}

export interface I18nContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function clearQueryLang(): void {
  if (typeof window === 'undefined' || !window.location?.search) return;
  try {
    const params = new URLSearchParams(window.location.search);
    if (!params.has('lang')) return;
    params.delete('lang');
    const search = params.toString();
    const pathname = window.location.pathname ?? '/';
    const hash = window.location.hash ?? '';
    const nextUrl = `${pathname}${search ? `?${search}` : ''}${hash}`;
    if (typeof window.history?.replaceState === 'function') {
      window.history.replaceState({}, '', nextUrl);
    }
  } catch {
    // Ignore history/URL errors in non-browser or restricted environments
  }
}

export function I18nProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [locale, setLocaleState] = useState<Locale>(() => detectInitialLocale());

  const setLocale = useCallback((next: Locale) => {
    if (!isLocale(next)) return;
    setLocaleState(next);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(LOCALE_STORAGE_KEY, next);
      }
    } catch {
      // Ignore storage quota/privacy errors
    }
    clearQueryLang();
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = locale;
    document.title = translate(locale, 'app.documentTitle');
  }, [locale]);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) =>
      translate(locale, key, params),
    [locale],
  );

  const value = useMemo<I18nContextValue>(
    () => ({ locale, setLocale, t }),
    [locale, setLocale, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (ctx) return ctx;

  // Safe fallback if a component renders outside I18nProvider
  const fallbackLocale = getStoredLocale();
  return {
    locale: fallbackLocale,
    setLocale: (next: Locale) => {
      if (!isLocale(next)) return;
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(LOCALE_STORAGE_KEY, next);
        }
      } catch {
        // Ignore storage errors
      }
      clearQueryLang();
    },
    t: (key: TranslationKey, params?: Record<string, string | number>) =>
      translate(fallbackLocale, key, params),
  };
}
