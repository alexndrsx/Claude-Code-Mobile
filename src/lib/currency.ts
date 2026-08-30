import { DEFAULT_CURRENCY } from "./config";

/**
 * Currency handling. AUD by default; the currency code flows through so more
 * currencies can be supported later by changing the stored setting.
 */

const formatters = new Map<string, Intl.NumberFormat>();

function formatterFor(currency: string): Intl.NumberFormat {
  let f = formatters.get(currency);
  if (!f) {
    f = new Intl.NumberFormat("en-AU", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    formatters.set(currency, f);
  }
  return f;
}

export function formatMoney(
  value: number | null | undefined,
  currency: string = DEFAULT_CURRENCY,
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return formatterFor(currency).format(value);
}

/** Compact form for tight UI spots: $1.2k, $18, $4.50 */
export function formatMoneyCompact(
  value: number | null | undefined,
  currency: string = DEFAULT_CURRENCY,
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  if (Math.abs(value) >= 1000) {
    const f = new Intl.NumberFormat("en-AU", {
      style: "currency",
      currency,
      notation: "compact",
      maximumFractionDigits: 1,
    });
    return f.format(value);
  }
  if (Number.isInteger(value)) {
    return formatterFor(currency).format(value).replace(/\.00$/, "");
  }
  return formatterFor(currency).format(value);
}

/** Signed change, e.g. "+$8.00" / "-$3.50" */
export function formatMoneyChange(
  value: number,
  currency: string = DEFAULT_CURRENCY,
): string {
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  return sign + formatMoney(Math.abs(value), currency);
}

/** Percentage change between two values, e.g. "+200%". Null when undefined. */
export function percentChange(
  from: number | null | undefined,
  to: number | null | undefined,
): number | null {
  if (
    from === null ||
    from === undefined ||
    to === null ||
    to === undefined ||
    from === 0
  ) {
    return null;
  }
  return ((to - from) / Math.abs(from)) * 100;
}

export function formatPercent(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "—";
  const sign = value > 0 ? "+" : "";
  const rounded = Math.abs(value) >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${sign}${rounded}%`;
}

/** Parse user-entered money text ("$12.50", "12,50", " 8 ") to a number. */
export function parseMoney(input: string): number | null {
  const cleaned = input.replace(/[^0-9.,-]/g, "").replace(/,/g, ".");
  if (!cleaned) return null;
  const n = Number.parseFloat(cleaned);
  if (Number.isNaN(n)) return null;
  return Math.round(n * 100) / 100;
}
