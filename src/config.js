import 'dotenv/config';

export const config = {
  botToken: process.env.BOT_TOKEN,
  openF1BaseUrl: 'https://api.openf1.org/v1',
  cacheTtlMs: 5 * 60 * 1000,
  defaultLang: 'ru',
};
