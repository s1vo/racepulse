import { setUserLang, getUserLang, t } from '../i18n/index.js';
import { mainMenuKeyboard, languageKeyboard } from '../keyboards/main.keyboard.js';

export function registerLanguageCommand(bot) {
  // Inline button callback for language selection
  bot.action(/^lang:(.+)$/, async (ctx) => {
    const lang = ctx.match[1];
    setUserLang(ctx.from.id, lang);

    await ctx.answerCbQuery();
    await ctx.editMessageText(t(lang, 'language_selected'));
    return ctx.reply(t(lang, 'menu'), mainMenuKeyboard(lang));
  });

  // Text button "🌍 Язык" / "🌍 Language"
  bot.hears(/🌍/, (ctx) => {
    const lang = getUserLang(ctx.from.id);
    return ctx.reply(t(lang, 'choose_language'), languageKeyboard());
  });
}
