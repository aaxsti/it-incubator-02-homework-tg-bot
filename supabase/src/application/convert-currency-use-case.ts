import { frankfurterApiClient } from "../adapters/frankfurter-api-client.ts";

const currencyCode = /^(?:[A-Z]{3}|USDC|USDT)$/i;

function decimalParts(value: string) {
  const [mantissa, exponent = "0"] = value.split("e");
  const [whole, fraction = ""] = mantissa.split(".");
  return {
    digits: BigInt(whole + fraction),
    scale: fraction.length - Number(exponent),
  };
}

function multiplyDecimals(amount: string, rate: number) {
  const left = decimalParts(amount);
  const right = decimalParts(String(rate));
  const digits = String(left.digits * right.digits);
  const scale = left.scale + right.scale;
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
      const rate = from === to ? 1 : quote.rate;
      const convertedAmount = multiplyDecimals(normalizedAmount, rate);

      return {
        ok: true,
        data: { amount, from, to, rate, date, convertedAmount },
      } as const;
    } catch {
      return { ok: false, error: "RATE_UNAVAILABLE" } as const;
    }
  },
};
