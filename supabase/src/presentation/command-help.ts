import type { Command } from "../application/show-commands-use-case.ts";

type CommandHelp = { description: string; args?: string; example?: string };

export const commandHelp: Record<Command, CommandHelp> = {
  "/start": { description: "приветствие" },
  "/convert": {
    args: "<сумма> <из валюты> <в валюту>",
    description: "конвертация",
    example: "/convert 100 USD EUR",
  },
  "/weather": {
    args: "<город>",
    description: "погода сейчас",
    example: "/weather Минск",
  },
  "/joke": {
    args: "[категория]",
    description: "шутка",
    example: "/joke programming",
  },
  "/dog": { description: "случайное фото собаки" },
  "/fact": { description: "случайный факт на английском" },
};
