import { formatDate, formatTime } from './date.js';

const SESSION_TRANSLATIONS = {
  ru: {
    Race: 'Гонка',
    Qualifying: 'Квалификация',
    Sprint: 'Спринт',
    'Sprint Qualifying': 'Спринт-квалификация',
    'Sprint Shootout': 'Спринт-шут-аут',
    'Practice 1': 'Практика 1',
    'Practice 2': 'Практика 2',
    'Practice 3': 'Практика 3',
    'Practice 4': 'Практика 4',
    'Testing 1': 'Тесты 1',
    'Testing 2': 'Тесты 2',
    'Testing 3': 'Тесты 3',
  },
  en: {},
};

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

export function localizeSessionName(name, lang) {
  return SESSION_TRANSLATIONS[lang]?.[name] || name;
}

export function formatDateTime(isoString, lang, offsetHours) {
  return `${formatDate(isoString, lang, offsetHours)}, ${formatTime(isoString, offsetHours)}`;
}

export function getDriverName(driver) {
  return (
    driver?.full_name ||
    driver?.broadcast_name ||
    [driver?.first_name, driver?.last_name].filter(Boolean).join(' ') ||
    driver?.name_acronym ||
    `#${driver?.driver_number ?? '?'}`
  );
}

export function getDriverShortName(driver) {
  return driver?.name_acronym || driver?.last_name || getDriverName(driver);
}

export function getDriverDisplay(driver) {
  return `${getDriverShortName(driver)} #${driver.driver_number}`;
}

export function formatPosition(position) {
  if (!Number.isFinite(Number(position))) {
    return '---';
  }

  return String(position).padStart(2, ' ');
}

export function formatTimingValue(value) {
  if (Array.isArray(value)) {
    return value.map((item) => formatTimingValue(item)).join(' / ');
  }

  const numericValue = Number(value);

  if (!Number.isFinite(numericValue)) {
    return value ? String(value) : '---';
  }

  if (numericValue >= 3600) {
    const hours = Math.floor(numericValue / 3600);
    const minutes = Math.floor((numericValue % 3600) / 60);
    const seconds = (numericValue % 60).toFixed(3).padStart(6, '0');
    return `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`;
  }

  const minutes = Math.floor(numericValue / 60);
  const seconds = (numericValue % 60).toFixed(3).padStart(6, '0');
  return `${minutes}:${seconds}`;
}

export function formatGap(value) {
  const numericValue = Number(value);

  if (!Number.isFinite(numericValue)) {
    return value ? String(value) : '---';
  }

  if (numericValue === 0) {
    return 'Leader';
  }

  return `+${formatTimingValue(numericValue)}`;
}

export function getLatestRecord(records, dateField = 'date') {
  return [...records]
    .filter((record) => record?.[dateField])
    .sort((left, right) => new Date(right[dateField]) - new Date(left[dateField]))[0] ?? null;
}

export function getLatestRecordsByKey(records, keyField, dateField = 'date') {
  const latestByKey = new Map();

  for (const record of [...records].sort(
    (left, right) => new Date(right[dateField]) - new Date(left[dateField]),
  )) {
    const key = record?.[keyField];

    if (key === undefined || latestByKey.has(key)) {
      continue;
    }

    latestByKey.set(key, record);
  }

  return latestByKey;
}

export function pickBestLap(laps) {
  return laps.reduce((best, lap) => {
    if (!isFiniteNumber(lap?.lap_duration)) {
      return best;
    }

    if (!best || lap.lap_duration < best.lap_duration) {
      return lap;
    }

    return best;
  }, null);
}

export function pickLatestStint(stints) {
  return [...stints].sort((left, right) => {
    const rightLap = right?.lap_end ?? right?.lap_start ?? 0;
    const leftLap = left?.lap_end ?? left?.lap_start ?? 0;
    return rightLap - leftLap;
  })[0] ?? null;
}
