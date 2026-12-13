import { frankfurterApiClient } from "../adapters/frankfurter-api-client.ts";

const currencyCode = /^[A-Z]{3,}$/i;

function decimalParts(value: string) {
  const [mantissa, exponent = "0"] = value.split(/e/i);
  const [whole, fraction = ""] = mantissa.split(".");
  return {
    digits: BigInt(whole + fraction),
    scale: fraction.length - Number(exponent),
  };
}

function decimalText(value: bigint, scale: number) {
  const digits = String(value);
  if (scale <= 0) return digits + "0".repeat(-scale);

  const padded = digits.padStart(scale + 1, "0");
  return `${padded.slice(0, -scale)}.${padded.slice(-scale)}`;
}

export const convertCurrencyUseCase = {
  async execute(
    amountInput?: string,
    fromInput?: string,
    toInput?: string,
    ...extraArgs: string[]
  ) {
    const amountText = String(amountInput ?? "").trim();
    const normalizedAmount = amountText.replace(",", ".");
    const amount = Number(normalizedAmount);
    const fromCode = String(fromInput ?? "").trim();
    const toCode = String(toInput ?? "").trim();

    if (
      extraArgs.length ||
      !/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(amountText) ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !currencyCode.test(fromCode) ||
      !currencyCode.test(toCode)
    ) {
      return { ok: false, error: "INVALID_INPUT" } as const;
    }

    const from = fromCode.toUpperCase();
    const to = toCode.toUpperCase();
    try {
      const quote = await frankfurterApiClient.fetchExchangeRate(from, to);
      if ("invalidCurrency" in quote) {
        return {
          ok: false,
          error: "UNKNOWN_CURRENCY",
          currency: quote.invalidCurrency,
        } as const;
      }

      const { date } = quote;
      const source = decimalParts(normalizedAmount);
      const rate = decimalParts(from === to ? "1" : quote.rate);
      const convertedAmount = decimalText(
        source.digits * rate.digits,
        source.scale + rate.scale,
      );

      return {
        ok: true,
        data: {
          amount: decimalText(source.digits, source.scale),
          from,
          to,
          rate: decimalText(rate.digits, rate.scale),
          date,
          convertedAmount,
        },
      } as const;
    } catch {
      return { ok: false, error: "RATE_UNAVAILABLE" } as const;
    }
  },
};
