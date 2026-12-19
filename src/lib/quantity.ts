const FRACTIONS: [number, string][] = [
  [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'],
];
const METRIC = new Set(['g', 'kg', 'mg', 'ml', 'l', 'cl', 'dl']);

/** 1.5 becomes "1½" for cups and spoons, but stays "1.5" for metric units. */
export function formatNumber(value: number, unit: string | null): string {
  if (!unit || !METRIC.has(unit)) {
    const whole = Math.floor(value);
    const fraction = FRACTIONS.find(([amount]) => Math.abs(value - whole - amount) < 0.01);
    if (fraction && whole < 100) return `${whole || ''}${fraction[1]}`;
  }
  const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2;
  const rounded = Number(value.toFixed(digits));
  return String(rounded === 0 ? Number(value.toPrecision(1)) : rounded);
}

export function formatQuantity(quantity: number | null, unit: string | null): string {
  if (quantity === null) return unit ?? '';
  return [formatNumber(quantity, unit), unit].filter(Boolean).join(' ');
}

/** Reads "2", "1.5", "1,5", "1/2" or "1 1/2". Returns undefined if it is not a number. */
export function parseQuantity(input: string): number | null | undefined {
  const text = input.trim().replace(',', '.');
  if (!text) return null;
  const fraction = /^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/.exec(text);
  if (fraction) {
    const value = Number(fraction[1] ?? 0) + Number(fraction[2]) / Number(fraction[3]);
    return Number.isFinite(value) ? value : undefined;
  }
  return /^(\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : undefined;
}

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ''}`;
}
