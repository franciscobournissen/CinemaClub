/** Formats a price in pesos with the es-AR thousands separator: 3500 → "$3.500". */
export function formatPrice(value: number): string {
  return '$' + value.toLocaleString('es-AR', { maximumFractionDigits: 2 });
}
