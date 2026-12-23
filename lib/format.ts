export function formatUsd(amount: number, options?: { whole?: boolean }): string {
  const abs = Math.abs(amount);
  const useWhole = options?.whole ?? abs >= 1_000;
  const formatter = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: useWhole ? 0 : 2,
    maximumFractionDigits: useWhole ? 0 : 2,
  });
  return formatter.format(amount);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(Math.round(value));
}

export function formatPercent(fraction: number): string {
  return `${Math.round(fraction * 100)}%`;
}
