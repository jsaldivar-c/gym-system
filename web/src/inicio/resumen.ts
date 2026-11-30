// El dashboard de Inicio (spec 0014): qué tarjetas hay, en qué orden y cómo se leen.
// Funciones puras: se prueban sin React.
import type { Estado } from "../clientes/tipos";

/** El orden en que se atienden: primero lo que pide una acción hoy. */
export const ORDEN_TARJETAS = ["VENCIDO", "POR_VENCER", "ACTIVO", "SIN_MEMBRESIA"] as const satisfies readonly Estado[];

/** La frase bajo cada número: qué significa y qué hacer. */
export const PISTA: Record<Estado, string> = {
  VENCIDO: "Ya deben su membresía",
  POR_VENCER: "Avísales antes de que venza",
  ACTIVO: "Al corriente",
  SIN_MEMBRESIA: "Registrados que nunca han pagado",
};

// "Por vencer" y "sin membresía" no cambian en plural: "1 por vencer", "6 por vencer".
const SINGULAR: Record<Estado, string> = {
  VENCIDO: "vencido",
  POR_VENCER: "por vencer",
  ACTIVO: "activo",
  SIN_MEMBRESIA: "sin membresía",
};
const PLURAL: Record<Estado, string> = {
  VENCIDO: "vencidos",
  POR_VENCER: "por vencer",
  ACTIVO: "activos",
  SIN_MEMBRESIA: "sin membresía",
};

/** "1 vencido" / "12 vencidos" / "1,250 activos". Es el nombre accesible de cada tarjeta. */
export function contarEstado(n: number, estado: Estado): string {
  return `${n.toLocaleString("es-MX")} ${n === 1 ? SINGULAR[estado] : PLURAL[estado]}`;
}

/** "1 cliente en total" / "106 clientes en total". */
export function contarTotal(n: number): string {
  return n === 1 ? "1 cliente en total" : `${n.toLocaleString("es-MX")} clientes en total`;
}

const formatoHoy = new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long" });

/** "domingo, 29 de noviembre": con la zona del dispositivo, como "Hoy" en la spec 0013. */
export function fechaDeHoy(ahora = new Date()): string {
  return formatoHoy.format(ahora);
}
