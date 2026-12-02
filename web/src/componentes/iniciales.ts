// Las iniciales del avatar de la barra lateral (spec 0021).
/** "Ana María López" → "AL": las iniciales para el avatar. */
export function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  const primera = partes[0]?.[0] ?? "";
  const ultima = partes.length > 1 ? (partes.at(-1)?.[0] ?? "") : "";
  return (primera + ultima).toUpperCase();
}
