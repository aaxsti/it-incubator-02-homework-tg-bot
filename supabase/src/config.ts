import { env } from "node:process";

interface Config {
  telegramToken: string;
  webhookSecret: string;
  weatherApiKey: string;
  publicUrl: string;
}

// Values come from environment variables (locally from .env, see .env.example).
const rawConfig: Record<keyof Config, string | undefined> = {
  telegramToken: env.TELEGRAM_BOT_TOKEN,
  webhookSecret: env.WEBHOOK_SECRET,
  // Free key after registration: https://www.weatherapi.com/my/
  weatherApiKey: env.WEATHER_API_KEY,
  publicUrl: env.PUBLIC_URL,
};

const missing = Object.entries(rawConfig)
  .filter(([, value]) => !value?.trim())
  .map(([key]) => key);
if (missing.length > 0) {
  throw new Error(
    `Missing config values (check environment variables, see .env.example): ${missing.join(", ")}`,
  );
}

export const config = rawConfig as Config;
