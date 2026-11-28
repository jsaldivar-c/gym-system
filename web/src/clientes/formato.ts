// Funciones puras para mostrar datos. Sin React: se prueban con un simple expect.
import type { Cliente, Estado, EstadoCliente } from "./tipos";

/** "5512345678" → "(55) 1234-5678". Si no son 10 dígitos, se muestra tal cual (mejor eso que inventar). */
export function formatearTelefono(telefono: string): string {
  const m = /^(\d{2})(\d{4})(\d{4})$/.exec(telefono);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : telefono;
}

/** "López García, Ana": la lista va ordenada por apellidos. */
export function nombreCompleto(cliente: Pick<Cliente, "nombres" | "apellidos">): string {
  return `${cliente.apellidos}, ${cliente.nombres}`;
}

export const ETIQUETA_ESTADO: Record<Estado, string> = {
  ACTIVO: "Activo",
  POR_VENCER: "Por vencer",
  VENCIDO: "Vencido",
  SIN_MEMBRESIA: "Sin membresía",
};

/** Para los filtros, en plural: "muéstrame los vencidos". */
export const ETIQUETA_FILTRO: Record<Estado, string> = {
  ACTIVO: "Activos",
  POR_VENCER: "Por vencer",
  VENCIDO: "Vencidos",
  SIN_MEMBRESIA: "Sin membresía",
};

const dias = (n: number) => (n === 1 ? "1 día" : `${n} días`);

/** El detalle bajo el badge: "Vence mañana", "Venció hace 5 días"… */
export function detalleEstado({ estado, diasRestantes }: Pick<EstadoCliente, "estado" | "diasRestantes">): string {
  if (estado === "SIN_MEMBRESIA" || diasRestantes === null) return "Nunca ha pagado";
  if (diasRestantes === 0) return "Vence hoy";
  if (diasRestantes === 1) return "Vence mañana";
  if (diasRestantes === -1) return "Venció ayer";
  return diasRestantes > 0 ? `Vence en ${dias(diasRestantes)}` : `Venció hace ${dias(-diasRestantes)}`;
}

/** "1 cliente" / "137 clientes" (con separador de miles: "1,250 clientes"). */
export function contarClientes(total: number): string {
  return total === 1 ? "1 cliente" : `${total.toLocaleString("es-MX")} clientes`;
}
