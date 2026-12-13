import type { convertCurrencyUseCase } from "../application/convert-currency-use-case.ts";

const usage =
  "Формат: /convert <сумма> <из валюты> <в валюту>\nНапример: /convert 100 USD EUR";
const amountFormat = new Intl.NumberFormat("en-US");

function formatExactDecimal(value: string, groupThousands: boolean) {
  const [whole, fraction = ""] = value.split(".");
  const integer = groupThousands ? amountFormat.format(BigInt(whole)) : whole;
  const decimals = fraction.replace(/0+$/, "");
  return decimals ? `${integer}.${decimals}` : integer;
}

function formatConvertedAmount(value: string) {
  const [whole, fraction = ""] = value.split(".");
  const places = 4;
  const units = BigInt(whole + fraction.slice(0, places).padEnd(places, "0"));
  const rounded = units + (fraction.charAt(places) >= "5" ? 1n : 0n);
  const digits = rounded.toString().padStart(places + 1, "0");
  return formatExactDecimal(
    `${digits.slice(0, -places)}.${digits.slice(-places)}`,
    true,
  );
}

export const currencyPresenter = {
  format(result: Awaited<ReturnType<typeof convertCurrencyUseCase.execute>>) {
    if (!result.ok) {
      const errors = {
        INVALID_INPUT: `🤔 Не понял запрос.\n${usage}`,
        UNKNOWN_CURRENCY:
          `❌ Не знаю такую валюту (${result.currency}).\n${usage}`,
        RATE_UNAVAILABLE: "⚠️ Сервис курсов сейчас недоступен, попробуй позже.",
      };
      return errors[result.error] ?? errors.RATE_UNAVAILABLE;
    }

    const { amount, from, to, convertedAmount, rate, date } = result.data;
    return `💱 ${formatExactDecimal(amount, true)} ${from} = ${
      formatConvertedAmount(convertedAmount)
    } ${to}\nКурс на ${date}: 1 ${from} = ${
      formatExactDecimal(rate, false)
    } ${to}`;
  },
};
