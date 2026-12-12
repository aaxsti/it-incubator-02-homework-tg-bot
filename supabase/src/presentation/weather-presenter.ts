import type { showWeatherUseCase } from "../application/show-weather-use-case.ts";

const usage = "Формат: /weather <город>\nНапример: /weather Минск";

export const weatherPresenter = {
  format(result: Awaited<ReturnType<typeof showWeatherUseCase.execute>>) {
    if (!result.ok) {
      const city = result.city?.replace(/^(.{120}).+$/su, "$1…");
      const errors = {
        EMPTY_CITY: `🤔 Не указан город.\n${usage}`,
        CITY_NOT_FOUND: `❌ Не нашёл город «${city}».\n${usage}`,
        SERVICE_UNAVAILABLE:
          "⚠️ Сервис погоды сейчас недоступен, попробуй позже.",
      };
      return errors[result.error] ?? errors.SERVICE_UNAVAILABLE;
    }

    const {
      city,
      country,
      localTime,
      description,
      tempC,
      feelsLikeC,
      windKph,
      humidity,
    } = result.data;
    return `🌤 ${city}, ${country} (${localTime})\n${description}, ${tempC}°C (ощущается как ${feelsLikeC}°C)\nВетер ${windKph} км/ч, влажность ${humidity}%`;
  },
};
