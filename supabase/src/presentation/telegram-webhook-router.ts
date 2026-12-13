import { convertCurrencyUseCase } from "../application/convert-currency-use-case.ts";
import { showCommandsUseCase } from "../application/show-commands-use-case.ts";
import { showDogUseCase } from "../application/show-dog-use-case.ts";
import { showFactUseCase } from "../application/show-fact-use-case.ts";
import { showJokeUseCase } from "../application/show-joke-use-case.ts";
import { showStartUseCase } from "../application/show-start-use-case.ts";
import { showWeatherUseCase } from "../application/show-weather-use-case.ts";
import { telegramApiClient } from "../adapters/telegram-api-client.ts";
import { commandsPresenter } from "./commands-presenter.ts";
import { currencyPresenter } from "./currency-presenter.ts";
import { dogPresenter } from "./dog-presenter.ts";
import { factPresenter } from "./fact-presenter.ts";
import { jokePresenter } from "./joke-presenter.ts";
import { startPresenter } from "./start-presenter.ts";
import { weatherPresenter } from "./weather-presenter.ts";

type TelegramMessage = {
  chat?: { id?: unknown };
  text?: unknown;
  from?: { first_name?: unknown };
};

export type TelegramUpdate = {
  message?: TelegramMessage;
};

export async function routeMessage(message: TelegramMessage): Promise<void> {
  const chatId = message.chat?.id;
  if (
    typeof chatId !== "number" ||
    !Number.isSafeInteger(chatId) ||
    chatId === 0
  ) {
    return;
  }

  const text = typeof message.text === "string" ? message.text.trim() : "";
  const [commandToken] = text.split(/\s+/, 1);
  const command = commandToken.split("@", 1)[0].toLowerCase();
  const argument = text.slice(commandToken.length).trim();

  switch (command) {
    case "/start": {
      const firstName = message.from?.first_name;
      const result = showStartUseCase.execute(
        typeof firstName === "string" ? firstName : undefined,
      );
      await telegramApiClient.sendMessage(
        chatId,
        startPresenter.format(result),
      );
      return;
    }
    case "/weather": {
      const result = await showWeatherUseCase.execute(argument);
      await telegramApiClient.sendMessage(
        chatId,
        weatherPresenter.format(result),
      );
      return;
    }
    case "/convert": {
      const [amount, from, to, ...extraArgs] = argument.split(/\s+/);
      const result = await convertCurrencyUseCase.execute(
        amount,
        from,
        to,
        ...extraArgs,
      );
      await telegramApiClient.sendMessage(
        chatId,
        currencyPresenter.format(result),
      );
      return;
    }
    case "/joke": {
      const result = await showJokeUseCase.execute(argument);
      await telegramApiClient.sendMessage(
        chatId,
        jokePresenter.format(result),
      );
      return;
    }
    case "/fact": {
      const result = await showFactUseCase.execute();
      await telegramApiClient.sendMessage(
        chatId,
        factPresenter.format(result),
      );
      return;
    }
    case "/dog": {
      const result = await showDogUseCase.execute();
      if (!result.ok) {
        await telegramApiClient.sendMessage(
          chatId,
          dogPresenter.format(result),
        );
        return;
      }
      try {
        await telegramApiClient.sendPhoto(
          chatId,
          result.data.photoUrl,
          dogPresenter.format(result),
        );
      } catch {
        const fallback = dogPresenter.format({
          ok: false,
          error: "PHOTO_SEND_FAILED",
        });
        await telegramApiClient.sendMessage(chatId, fallback);
      }
      return;
    }
    default: {
      const result = showCommandsUseCase.execute();
      await telegramApiClient.sendMessage(
        chatId,
        commandsPresenter.format(result),
      );
    }
  }
}
