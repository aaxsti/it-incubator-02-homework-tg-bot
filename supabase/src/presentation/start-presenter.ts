import type { showStartUseCase } from "../application/show-start-use-case.ts";
import { commandHelp } from "./command-help.ts";

export const startPresenter = {
  format(result: ReturnType<typeof showStartUseCase.execute>) {
    const { firstName, commands } = result.data;
    const examples = commands.map((name) => commandHelp[name].example ?? name);
    const greeting = firstName ? `👋 Привет, ${firstName}!` : "👋 Привет!";
    return `${greeting} Я умею конвертировать валюты, показывать погоду, шутить, присылать фото собак и рассказывать факты на английском.\nПопробуй, например:\n${examples.join("\n")}`;
  },
};
