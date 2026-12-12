import type { showFactUseCase } from "../application/show-fact-use-case.ts";

export const factPresenter = {
  format(result: Awaited<ReturnType<typeof showFactUseCase.execute>>) {
    return result.ok
      ? result.data.text
      : "⚠️ Сервис фактов сейчас недоступен, попробуй позже.";
  },
};
