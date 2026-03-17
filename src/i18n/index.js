import ru from './ru.json' with { type: 'json' };
import en from './en.json' with { type: 'json' };

const locales = { ru, en };

const userLanguages = new Map();
const userTimezones = new Map();

export function setUserLang(userId, lang) {
  userLanguages.set(userId, lang);
}

export function getUserLang(userId) {
  return userLanguages.get(userId) || 'ru';
}

export function setUserTimezone(userId, offsetHours) {
  userTimezones.set(userId, offsetHours);
}

/**
 * Get user timezone offset in hours. Default: +3 (MSK).
 */
export function getUserTimezone(userId) {
  return userTimezones.get(userId) ?? 3;
}

/**
 * Translate a key for a given language.
 * Supports simple placeholder replacement: t(lang, 'date', { date: '14 сентября' })
 */
export function t(lang, key, params = {}) {
  const locale = locales[lang] || locales.ru;
  let value = locale[key] ?? key;

  if (typeof value === 'string') {
    for (const [k, v] of Object.entries(params)) {
      value = value.replace(`{${k}}`, v);
    }
  }

  return value;
}

/**
 * Get raw locale data (e.g. months array).
 */
export function getLocaleData(lang, key) {
  const locale = locales[lang] || locales.ru;
  return locale[key];
}
