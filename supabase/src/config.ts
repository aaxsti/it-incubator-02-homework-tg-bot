import { env } from "node:process";

interface Config {
  telegramToken: string;
  webhookSecret: string;
  weatherApiKey: string;
  publicUrl?: string;
}

const rawConfig: Record<keyof Omit<Config, "publicUrl">, string | undefined> = {
  telegramToken: env.TELEGRAM_BOT_TOKEN,
  webhookSecret: env.WEBHOOK_SECRET,
  weatherApiKey: env.WEATHER_API_KEY,
};

const missing = Object.entries(rawConfig)
  .filter(([, value]) => !value?.trim())
  .map(([key]) => key);
if (missing.length > 0) {
  throw new Error(
    `Missing config values (check environment variables, see .env.example): ${
      missing.join(", ")
    }`,
  );
}

export const config: Config = {
  ...rawConfig as Omit<Config, "publicUrl">,
  publicUrl: env.PUBLIC_URL?.trim() || undefined,
};
