import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import arMessages from './ar.json';
import enMessages from './en.json';

export type Locale = 'ar' | 'en';
export type TextDirection = 'rtl' | 'ltr';

type TranslationDict = typeof arMessages;

const DICTIONARIES: Record<Locale, TranslationDict> = {
  ar: arMessages,
  en: enMessages,
};

const STORAGE_KEY = 'craybox-locale';

interface I18nContextValue {
  locale: Locale;
  dir: TextDirection;
  isRtl: boolean;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  t: (path: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function readInitialLocale(): Locale {
  if (typeof window === 'undefined') {
    return 'ar';
  }
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'ar' || stored === 'en') {
      return stored;
    }
  } catch {
    // Ignore storage read errors in restricted iframe contexts.
  }
  return 'ar';
}

function resolveKey(dict: Record<string, unknown>, path: string): string {
  const segments = path.split('.');
  let current: unknown = dict;
  for (const segment of segments) {
    if (current && typeof current === 'object' && segment in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[segment];
    } else {
      return path;
    }
  }
  return typeof current === 'string' ? current : path;
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(readInitialLocale);
  const dir: TextDirection = locale === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    const root = document.documentElement;
    root.lang = locale;
    root.dir = dir;
    try {
      window.localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      // Ignore storage write errors.
    }
  }, [locale, dir]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => (prev === 'ar' ? 'en' : 'ar'));
  }, []);

  const t = useCallback(
    (path: string) => resolveKey(DICTIONARIES[locale] as unknown as Record<string, unknown>, path),
    [locale],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      dir,
      isRtl: dir === 'rtl',
      setLocale,
      toggleLocale,
      t,
    }),
    [locale, dir, setLocale, toggleLocale, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside I18nProvider');
  }
  return ctx;
}
