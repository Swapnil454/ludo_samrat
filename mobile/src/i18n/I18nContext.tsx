import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { localDb } from '../db/localDb';
import type { AppSettingsRecord } from '../db/schema';
import { formatLocalizedNumber } from './formatNumber';
import { DEFAULT_LANG, getLanguageOption, type LangCode, type LanguageOption } from './languages';
import { translate, type TranslationKey } from './translations';

interface I18nContextValue {
  lang: LangCode;
  languageOption: LanguageOption;
  settings: AppSettingsRecord;
  t: (key: TranslationKey) => string;
  fmtNum: (value: number) => string;
  setLanguage: (code: LangCode) => void;
  updateSettings: (partial: Partial<Omit<AppSettingsRecord, 'updated_at'>>) => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettingsRecord>(() => localDb.settings.get());
  const lang = (getLanguageOption(settings.language).code ?? DEFAULT_LANG) as LangCode;

  const updateSettings = useCallback((partial: Partial<Omit<AppSettingsRecord, 'updated_at'>>) => {
    const next = localDb.settings.update(partial);
    setSettings(next);
  }, []);

  const setLanguage = useCallback(
    (code: LangCode) => {
      updateSettings({ language: code });
    },
    [updateSettings],
  );

  const t = useCallback((key: TranslationKey) => translate(lang, key), [lang]);
  const fmtNum = useCallback((value: number) => formatLocalizedNumber(value, lang), [lang]);

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      languageOption: getLanguageOption(lang),
      settings,
      t,
      fmtNum,
      setLanguage,
      updateSettings,
    }),
    [lang, settings, t, fmtNum, setLanguage, updateSettings],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useTranslation(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    return {
      lang: DEFAULT_LANG,
      languageOption: getLanguageOption(DEFAULT_LANG),
      settings: localDb.settings.get(),
      t: (key: TranslationKey) => translate(DEFAULT_LANG, key),
      fmtNum: (value: number) => formatLocalizedNumber(value, DEFAULT_LANG),
      setLanguage: () => {},
      updateSettings: () => {},
    };
  }
  return ctx;
}
