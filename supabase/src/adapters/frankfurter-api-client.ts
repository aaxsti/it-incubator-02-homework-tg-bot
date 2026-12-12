import { fetchWithTimeout } from "./fetch-with-timeout.ts";

export const frankfurterApiClient = {
  async fetchExchangeRate(from: string, to: string) {
    const url = `https://api.frankfurter.dev/v2/rate/${encodeURIComponent(from)}/${encodeURIComponent(to)}`;
    const response = await fetchWithTimeout(url);

    if (response.status === 422) {
      const error = await response.json();
      const invalidCurrency = /^invalid currency:\s*([A-Z]+)$/i
        .exec(error?.message)?.[1]
        ?.toUpperCase();
      if (invalidCurrency === from || invalidCurrency === to)
        return { invalidCurrency };
    }
    if (!response.ok) {
      throw new Error(`Frankfurter API returned ${response.status}`);
    }

    const raw = await response.json();
    if (
      typeof raw?.rate !== "number" ||
      !Number.isFinite(raw.rate) ||
      raw.rate <= 0 ||
      typeof raw.date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(raw.date)
    ) {
      throw new Error("Frankfurter API returned invalid rate format");
    }

    return { rate: raw.rate, date: raw.date };
  },
};
