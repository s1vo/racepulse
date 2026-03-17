import { getLocaleData } from '../i18n/index.js';

/**
 * Apply timezone offset (in hours) to a UTC date.
 */
function applyOffset(isoString, offsetHours) {
  const date = new Date(isoString);
  return new Date(date.getTime() + offsetHours * 60 * 60 * 1000);
}

/**
 * Format a date string for the given language and timezone.
 * Returns: "14 сентября 2025" (ru) or "14 September 2025" (en)
 */
export function formatDate(isoString, lang, offsetHours = 3) {
  const date = applyOffset(isoString, offsetHours);
  const day = date.getUTCDate();
  const monthIndex = date.getUTCMonth();
  const year = date.getUTCFullYear();
  const months = getLocaleData(lang, 'months');

  return `${day} ${months[monthIndex]} ${year}`;
}

/**
 * Format time from an ISO string with timezone offset.
 * Returns: "16:00"
 */
export function formatTime(isoString, offsetHours = 3) {
  const date = applyOffset(isoString, offsetHours);
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');

  return `${hours}:${minutes}`;
}

/**
 * Format timezone label for display, e.g. "UTC+3" or "UTC-5".
 */
export function formatTimezoneLabel(offsetHours) {
  const sign = offsetHours >= 0 ? '+' : '';
  return `UTC${sign}${offsetHours}`;
}
