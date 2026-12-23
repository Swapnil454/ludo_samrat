import { localDb } from '../src/db/localDb';
import { DB_KEYS } from '../src/db/schema';
import { getPersistenceAdapter } from '../src/db/persistenceAdapter';
import { formatLocalizedNumber } from '../src/i18n/formatNumber';
import { LANGUAGES } from '../src/i18n/languages';
import { translate, TRANSLATION_KEYS, TRANSLATIONS } from '../src/i18n/translations';

describe('i18n (15 compact language packs) & app_settings DB', () => {
  beforeEach(() => {
    localDb.resetAll();
  });

  it('includes all 15 languages with exact aligned key counts and non-empty strings', () => {
    expect(LANGUAGES).toHaveLength(15);
    const expectedLen = TRANSLATION_KEYS.length;

    LANGUAGES.forEach(lang => {
      const pack = TRANSLATIONS[lang.code];
      expect(pack).toBeDefined();
      expect(pack.length).toBe(expectedLen);
      pack.forEach(entry => {
        expect(typeof entry).toBe('string');
        expect(entry.trim().length).toBeGreaterThan(0);
      });
    });
  });

  it('translates accurately across regional and global scripts', () => {
    expect(translate('en', 'settings.title')).toBe('Settings');
    expect(translate('hi', 'settings.title')).toBe('सेटिंग्स');
    expect(translate('mr', 'profile.title')).toBe('आकडेवारी');
    expect(translate('ar', 'settings.language')).toBe('اللغة');
    expect(translate('es', 'status.title')).toBe('FIJAR ESTADO');
    expect(translate('mr', 'home.online')).toBe('ऑनलाइन');
    expect(translate('mr', 'home.teamUp')).toBe('टीम बनवा');
    expect(translate('mr', 'home.claim')).toBe('प्राप्त करा');
  });

  it('formats localized numerals natively for Devanagari, Bengali, Gujarati, and Arabic', () => {
    expect(formatLocalizedNumber(50, 'mr')).toBe('५०');
    expect(formatLocalizedNumber(2750, 'hi')).toBe('२,७५०');
    expect(formatLocalizedNumber(50, 'bn')).toBe('৫০');
    expect(formatLocalizedNumber(5000, 'gu')).toBe('૫,૦૦૦');
    expect(formatLocalizedNumber(50, 'ar')).toBe('٥٠');
    expect(formatLocalizedNumber(2750, 'en')).toBe('2,750');
  });

  it('stores settings cleanly in separated app_settings table', () => {
    localDb.initForGuest({ displayName: 'Sam101', deviceId: 'dev_s1' });
    const next = localDb.settings.update({
      language: 'hi',
      audio_enabled: false,
      music_enabled: false,
      vibration_enabled: true,
      search_privacy: 'private',
    });

    expect(next.language).toBe('hi');
    expect(next.audio_enabled).toBe(false);
    expect(next.search_privacy).toBe('private');

    const rawProfile = JSON.parse(getPersistenceAdapter().getItem(DB_KEYS.PLAYER_PROFILE) ?? '{}');
    expect(rawProfile).not.toHaveProperty('language');
    expect(rawProfile).not.toHaveProperty('audio_enabled');
  });
});
