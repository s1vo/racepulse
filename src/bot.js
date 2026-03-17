import { Telegraf } from 'telegraf';
import { config } from './config.js';
import { registerStartCommand } from './commands/start.js';
import { registerLanguageCommand } from './commands/language.js';
import { registerNextRaceCommand } from './commands/nextRace.js';
import { registerRaceInfoCommands } from './commands/raceInfo.js';
import { registerScheduleCommand } from './commands/schedule.js';
import { registerTimezoneCommand } from './commands/timezone.js';

if (!config.botToken) {
  console.error('BOT_TOKEN is not set in .env');
  process.exit(1);
}

const bot = new Telegraf(config.botToken);

// Register commands
registerStartCommand(bot);
registerLanguageCommand(bot);
registerNextRaceCommand(bot);
registerRaceInfoCommands(bot);
registerScheduleCommand(bot);
registerTimezoneCommand(bot);

// Global error handler
bot.catch((err, ctx) => {
  console.error(`[Bot] Error for ${ctx.updateType}:`, err.message);
});

// Graceful shutdown
const shutdown = (signal) => {
  console.log(`\n[Bot] ${signal} received, shutting down...`);
  bot.stop(signal);
};

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));

// Launch
bot.launch();
console.log('[Bot] RacePulse is running');
