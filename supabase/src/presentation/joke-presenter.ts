import type { showJokeUseCase } from "../application/show-joke-use-case.ts";

const usage =
  "Формат: /joke или /joke <категория>\nНапример: /joke programming";

export const jokePresenter = {
  format(result: Awaited<ReturnType<typeof showJokeUseCase.execute>>) {
    if (!result.ok) {
      const category = result.category?.replace(/^(.{120}).+$/su, "$1…");
      const errors = {
        INVALID_INPUT: `🤔 Не понял запрос.\n${usage}`,
        NO_JOKES: `❌ Не нашёл шуток в категории «${category}».\n${usage}`,
        SERVICE_UNAVAILABLE:
          "⚠️ Сервис шуток сейчас недоступен, попробуй позже.",
      };
      return errors[result.error] ?? errors.SERVICE_UNAVAILABLE;
    }

    return `😄 ${result.data.lines.join("\n\n")}`;
  },
};
