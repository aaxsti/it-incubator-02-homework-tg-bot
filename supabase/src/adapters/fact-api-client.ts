import { fetchWithTimeout } from "./fetch-with-timeout.ts";

export const factApiClient = {
  async fetchRandomFact() {
    const response = await fetchWithTimeout(
      "https://uselessfacts.jsph.pl/api/v2/facts/random",
      {
        headers: { accept: "application/json" },
      },
    );
    if (!response.ok) {
      throw new Error(
        `Useless Facts request failed with status ${response.status}`,
      );
    }

    const raw = await response.json();
    if (typeof raw?.text !== "string" || !raw.text.trim()) {
      throw new Error("Useless Facts returned an invalid fact");
    }
    return raw.text;
  },
};
