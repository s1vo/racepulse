import { getUserLang, getUserTimezone, t } from '../i18n/index.js';
import { getNextRace } from '../services/openf1.service.js';
import { formatDate, formatTime, formatTimezoneLabel } from '../utils/date.js';

function formatRaceMessage(race, lang, offset) {
  const tz = formatTimezoneLabel(offset);
  const lines = [
    t(lang, 'next_race_title'),
    '',
    t(lang, 'event_name', { name: race.meeting_name }),
    t(lang, 'track', { location: race.circuit_short_name || race.location }),
    t(lang, 'country', { country: race.country_name }),
    '',
    t(lang, 'date', { date: formatDate(race.date_start, lang, offset) }),
    t(lang, 'time', { time: formatTime(race.date_start, offset), tz }),
  ];

  return lines.join('\n');
}

async function handleNextRace(ctx) {
  const lang = getUserLang(ctx.from.id);
  const offset = getUserTimezone(ctx.from.id);

  try {
    const race = await getNextRace();

    if (!race) {
      return ctx.reply(t(lang, 'no_upcoming_races'));
    }

    return ctx.reply(formatRaceMessage(race, lang, offset));
  } catch (error) {
    console.error('[NextRace] Error:', error.message);
    return ctx.reply(t(lang, 'no_data'));
  }
}

export function registerNextRaceCommand(bot) {
  bot.command('next', handleNextRace);
  bot.hears(/🔥/, handleNextRace);
}
