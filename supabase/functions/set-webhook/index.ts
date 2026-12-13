// Setup type definitions for built-in Supabase Runtime APIs
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { config } from "../../src/config.ts";
import { telegramApiClient } from "../../src/adapters/telegram-api-client.ts";

// Registers the telegram-webhook function as the bot's webhook; idempotent, safe to call any number of times
export default {
  fetch: withSupabase(
    {
      auth: "none",
    },
    async () => {
      if (!config.publicUrl) {
        return Response.json({ error: "PUBLIC_URL is required" }, {
          status: 500,
        });
      }
      const webhookUrl = new URL(
        "/functions/v1/telegram-webhook",
        config.publicUrl,
      ).href;
      const result = await telegramApiClient.setWebhook(
        webhookUrl,
        config.webhookSecret,
      );

      return Response.json({ webhookUrl, result });
    },
  ),
};
