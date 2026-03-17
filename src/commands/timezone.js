import { getUserLang, setUserTimezone, t } from '../i18n/index.js';
import { mainMenuKeyboard, timezoneKeyboard } from '../keyboards/main.keyboard.js';
import { formatTimezoneLabel } from '../utils/date.js';

export function registerTimezoneCommand(bot) {
  // Inline button callback for timezone selection
  bot.action(/^tz:(.+)$/, async (ctx) => {
    const lang = getUserLang(ctx.from.id);
    const offset = Number(ctx.match[1]);
    setUserTimezone(ctx.from.id, offset);

    const label = formatTimezoneLabel(offset);
    await ctx.answerCbQuery();
    await ctx.editMessageText(t(lang, 'timezone_selected', { tz: label }));
    return ctx.reply(t(lang, 'menu'), mainMenuKeyboard(lang));
  });

  // Text button "🕐"
  bot.hears(/🕐/, (ctx) => {
    const lang = getUserLang(ctx.from.id);
    return ctx.reply(t(lang, 'choose_timezone'), timezoneKeyboard());
  });
}
