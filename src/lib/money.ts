export function formatCents(cents: number): string {
  const dollars = (Math.abs(cents) / 100).toLocaleString('en-CA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${cents < 0 ? '−' : ''}$${dollars}`;
}

/** "$1,234.50" → 123450, "(12.00)" → -1200. 숫자가 아니면 null. */
export function parseCents(value: string | undefined): number | null {
  const cleaned = (value ?? '')
    .replace(/[$,\s]/g, '')
    .replace('−', '-')
    .replace(/^\((.*)\)$/, '-$1');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100);
}
