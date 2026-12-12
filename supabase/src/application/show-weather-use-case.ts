import { weatherApiClient } from "../adapters/weather-api-client.ts";

export const showWeatherUseCase = {
  async execute(cityInput?: string) {
    const city = String(cityInput ?? "")
      .trim()
      .replace(/\s+/g, " ");
    if (!city) {
      return { ok: false, error: "EMPTY_CITY" } as const;
    }

    try {
      const weather = await weatherApiClient.fetchWeather(city);
      if (!weather) {
        return { ok: false, error: "CITY_NOT_FOUND", city } as const;
      }

      return { ok: true, data: weather } as const;
    } catch {
      return { ok: false, error: "SERVICE_UNAVAILABLE" } as const;
    }
  },
};
