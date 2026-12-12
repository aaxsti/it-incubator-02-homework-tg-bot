import type { showDogUseCase } from "../application/show-dog-use-case.ts";

export const dogPresenter = {
  format(
    result:
      | Awaited<ReturnType<typeof showDogUseCase.execute>>
      | { ok: false; error: "PHOTO_SEND_FAILED" },
  ) {
    if (result.ok) return "🐶 Вот случайное фото собаки!";

    if (result.error === "PHOTO_SEND_FAILED") {
      return "⚠️ Не получилось отправить фото, попробуй ещё раз.";
    }

    return "⚠️ Сервис с фото собак сейчас недоступен, попробуй позже.";
  },
};
