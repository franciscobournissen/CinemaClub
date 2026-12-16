/** Formatea un precio en pesos con separador de miles es-AR: 3500 → "$3.500". */
export function formatPrice(value: number): string {
  return '$' + value.toLocaleString('es-AR', { maximumFractionDigits: 2 });
}
