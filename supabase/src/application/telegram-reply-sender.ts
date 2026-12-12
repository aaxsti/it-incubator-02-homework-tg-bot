import { telegramApiClient } from "../adapters/telegram-api-client.ts";

type TelegramReplySender = {
  sendMessage(chatId: number, text: string): Promise<unknown>;
  sendPhoto(chatId: number, photo: string): Promise<unknown>;
};

export const telegramReplySender: TelegramReplySender = telegramApiClient;
