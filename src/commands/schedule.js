import { getUserLang, getUserTimezone, t } from '../i18n/index.js';
import { getRaceEvents } from '../services/openf1.service.js';
import { formatDate, formatTime, formatTimezoneLabel } from '../utils/date.js';

function formatScheduleMessage(events, lang, offset) {
  const year = events[0]?.year || new Date().getFullYear();
  const header = t(lang, 'schedule_title', { year: String(year) });
  const tz = formatTimezoneLabel(offset);

  const lines = events.map((e) => {
    const date = formatDate(e.date_start, lang, offset);
    const time = formatTime(e.date_start, offset);
    return `${e.country_name} — ${e.meeting_name}\n   ${date}, ${time} (${tz})`;
  });

  return `${header}\n\n${lines.join('\n\n')}`;
}

async function handleSchedule(ctx) {
  const lang = getUserLang(ctx.from.id);
  const offset = getUserTimezone(ctx.from.id);

  try {
    const events = await getRaceEvents();

    if (!events.length) {
      return ctx.reply(t(lang, 'no_data'));
    }

    const message = formatScheduleMessage(events, lang, offset);

    if (message.length > 4096) {
      const mid = message.lastIndexOf('\n\n', 4000);
      await ctx.reply(message.slice(0, mid));
      return ctx.reply(message.slice(mid + 2));
    }

    return ctx.reply(message);
  } catch (error) {
    console.error('[Schedule] Error:', error.message);
    return ctx.reply(t(lang, 'no_data'));
  }
}

export function registerScheduleCommand(bot) {
  bot.command('schedule', handleSchedule);
  bot.hears(/📅/, handleSchedule);
}
