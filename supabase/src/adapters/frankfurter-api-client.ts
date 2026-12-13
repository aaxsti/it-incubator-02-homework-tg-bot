import { fetchWithTimeout } from "./fetch-with-timeout.ts";

export const frankfurterApiClient = {
  async fetchExchangeRate(from: string, to: string) {
    const url = `https://api.frankfurter.dev/v2/rate/${
      encodeURIComponent(from)
    }/${encodeURIComponent(to)}`;
    const response = await fetchWithTimeout(url);

    if (response.status === 422) {
      const { message } = (await response.json()) ?? {};
      if (typeof message === "string") {
        const invalidCurrency = /^invalid currency:\s*([A-Z]+)$/i
          .exec(message)?.[1]
          ?.toUpperCase();
        if (invalidCurrency === from || invalidCurrency === to) {
          return { invalidCurrency };
        }
      }
    }
    if (!response.ok) {
      throw new Error(`Frankfurter API returned ${response.status}`);
    }

    // Keep the original JSON digits before the rate is rounded to a Number.
    const rateSources = new WeakMap<object, string>();
    const raw = JSON.parse(await response.text(), function (
      this: object,
      key: string,
      value: unknown,
      context?: { source?: string },
    ) {
      if (key === "rate" && typeof value === "number" && context?.source) {
        rateSources.set(this, context.source);
      }
      return value;
    });
    const rate = rateSources.get(raw);
    if (
      rate === undefined ||
      !Number.isFinite(raw.rate) ||
      raw.rate <= 0 ||
      raw.base !== from ||
      raw.quote !== to ||
      typeof raw.date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(raw.date)
    ) {
      throw new Error("Frankfurter API returned invalid rate format");
    }

    return { rate, date: raw.date };
  },
};
