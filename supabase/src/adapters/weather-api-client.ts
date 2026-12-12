import { config } from "../config.ts";
import { fetchWithTimeout } from "./fetch-with-timeout.ts";

export const weatherApiClient = {
  async fetchWeather(city: string) {
    const url = new URL("https://api.weatherapi.com/v1/current.json");
    url.search = new URLSearchParams({
      key: config.weatherApiKey,
      q: city,
      lang: "ru",
    }).toString();

    const response = await fetchWithTimeout(url);
    if (response.status === 400) {
      const body = await response.json();
      if (body?.error?.code === 1006) return null;
    }
    if (!response.ok)
      throw new Error(`WeatherAPI.com returned ${response.status}`);

    const { location, current } = await response.json();
    const weather = {
      city: location?.name,
      country: location?.country,
      localTime: location?.localtime,
      description: current?.condition?.text,
      tempC: current?.temp_c,
      feelsLikeC: current?.feelslike_c,
      windKph: current?.wind_kph,
      humidity: current?.humidity,
    };

    if (
      ![
        weather.city,
        weather.country,
        weather.localTime,
        weather.description,
      ].every((field) => typeof field === "string" && field.trim()) ||
      ![
        weather.tempC,
        weather.feelsLikeC,
        weather.windKph,
        weather.humidity,
      ].every(Number.isFinite)
    ) {
      throw new Error("WeatherAPI.com returned an invalid response");
    }

    return weather;
  },
};
