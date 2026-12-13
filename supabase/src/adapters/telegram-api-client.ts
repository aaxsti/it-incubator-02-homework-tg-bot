import { config } from "../config.ts";
import { fetchWithTimeout } from "./fetch-with-timeout.ts";

export const telegramApiClient = {
  async call(method: string, body: Record<string, unknown>) {
    const response = await fetchWithTimeout(
      `https://api.telegram.org/bot${config.telegramToken}/${method}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      },
    ).catch(() => {
      throw new Error(`Telegram API ${method} request failed`);
    });
    if (!response.ok) {
      throw new Error(
        `Telegram API ${method} failed with HTTP ${response.status}`,
      );
    }

    const result = await response.json().catch(() => null);
    if (result?.ok !== true || result.result == null) {
      throw new Error(
        `Telegram API ${method} failed or returned an invalid response`,
      );
    }
    return result.result;
  },
  sendMessage(chatId: number, text: string) {
    return telegramApiClient.call("sendMessage", { chat_id: chatId, text });
  },
  sendPhoto(chatId: number, photo: string, caption?: string) {
    return telegramApiClient.call("sendPhoto", {
      chat_id: chatId,
      photo,
      caption,
    });
  },
  getWebhookInfo(): Promise<{ url: string }> {
    return telegramApiClient.call("getWebhookInfo", {});
  },
  setWebhook(url: string, secretToken?: string) {
    return telegramApiClient.call("setWebhook", {
      url,
      secret_token: secretToken,
      allowed_updates: ["message"],
    });
  },
};
