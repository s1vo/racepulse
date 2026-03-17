import { getUserLang, t } from '../i18n/index.js';
import { languageKeyboard } from '../keyboards/main.keyboard.js';

export function registerStartCommand(bot) {
  bot.start((ctx) => {
    const lang = getUserLang(ctx.from.id);
    return ctx.reply(t(lang, 'start'), languageKeyboard());
  });
}
