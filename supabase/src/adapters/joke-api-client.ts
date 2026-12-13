import { fetchWithTimeout } from "./fetch-with-timeout.ts";

export const jokeCategories = [
  "Any",
  "Programming",
  "Misc",
  "Dark",
  "Pun",
  "Spooky",
  "Christmas",
] as const;

export type JokeCategory = (typeof jokeCategories)[number];

export const jokeApiClient = {
  async fetchJoke(category: JokeCategory = "Any") {
    const url = `https://v2.jokeapi.dev/joke/${encodeURIComponent(category)}?safe-mode`;
    const response = await fetchWithTimeout(url);
    if (!response.ok && response.status !== 400 && response.status !== 404) {
      throw new Error(`JokeAPI request failed with status ${response.status}`);
    }

    const raw = await response.json();
    if (raw?.safe === false) {
      throw new Error("JokeAPI returned an unsafe response");
    }
    if (raw?.error === true && raw.code === 106 && raw.internalError !== true) {
      return null;
    }
    if (!response.ok || raw?.error !== false) {
      throw new Error("JokeAPI returned an error or an invalid response");
    }

    const responseCategory =
      jokeCategories.find((value) => value === raw.category) ?? category;
    if (
      raw.type === "single" &&
      typeof raw.joke === "string" &&
      raw.joke.trim()
    ) {
      return { category: responseCategory, lines: [raw.joke] };
    }
    if (
      raw.type === "twopart" &&
      typeof raw.setup === "string" &&
      raw.setup.trim() &&
      typeof raw.delivery === "string" &&
      raw.delivery.trim()
    ) {
      return { category: responseCategory, lines: [raw.setup, raw.delivery] };
    }

    throw new Error("JokeAPI returned an unsupported joke format");
  },
};
