import { Markup } from 'telegraf';
import { t } from '../i18n/index.js';

export function mainMenuKeyboard(lang) {
  return Markup.keyboard([
    [t(lang, 'btn_next_race'), t(lang, 'btn_schedule')],
    [t(lang, 'btn_weekend'), t(lang, 'btn_results')],
    [t(lang, 'btn_grid'), t(lang, 'btn_live')],
    [t(lang, 'btn_standings'), t(lang, 'btn_weather')],
    [t(lang, 'btn_driver'), t(lang, 'btn_incidents')],
    [t(lang, 'btn_language'), t(lang, 'btn_timezone')],
  ]).resize();
}

export function languageKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('🇷🇺 Русский', 'lang:ru')],
    [Markup.button.callback('🇬🇧 English', 'lang:en')],
  ]);
}

const TIMEZONES = [
  { label: '🇷🇺 Калининград (UTC+2)',  offset: 2 },
  { label: '🇷🇺 Москва (UTC+3)',        offset: 3 },
  { label: '🇷🇺 Самара (UTC+4)',         offset: 4 },
  { label: '🇷🇺 Екатеринбург (UTC+5)',   offset: 5 },
  { label: '🇬🇧 Лондон (UTC+0)',         offset: 0 },
  { label: '🇪🇺 Берлин (UTC+1)',         offset: 1 },
  { label: '🇺🇸 Нью-Йорк (UTC-5)',      offset: -5 },
  { label: '🇺🇸 Лос-Анджелес (UTC-8)',   offset: -8 },
];

export function timezoneKeyboard() {
  const buttons = TIMEZONES.map((tz) => [
    Markup.button.callback(tz.label, `tz:${tz.offset}`),
  ]);
  return Markup.inlineKeyboard(buttons);
}

function chunk(items, size) {
  const rows = [];

  for (let index = 0; index < items.length; index += size) {
    rows.push(items.slice(index, index + size));
  }

  return rows;
}

export function driverKeyboard(drivers) {
  const buttons = [...drivers]
    .sort((left, right) => left.driver_number - right.driver_number)
    .map((driver) =>
      Markup.button.callback(
        `${driver.name_acronym || driver.last_name || driver.full_name} #${driver.driver_number}`,
        `driver:${driver.session_key}:${driver.driver_number}`,
      ),
    );

  return Markup.inlineKeyboard(chunk(buttons, 2));
}
