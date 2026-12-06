// Funciones puras para mostrar datos. Sin React: se prueban con un simple expect.
import type { Cliente, Estado, EstadoCliente, MetodoPago } from "./tipos";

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

// ─── Ficha y cobro (spec 0011) ───

/** "Ana López García": en la ficha, el nombre como se dice en voz alta. */
export function nombreNatural(cliente: Pick<Cliente, "nombres" | "apellidos">): string {
  return `${cliente.nombres} ${cliente.apellidos}`;
}

const dinero = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

/** "500.00" → "$500.00". Solo para MOSTRAR: el dinero se manda y se recibe como texto, nunca como float. */
export function formatearDinero(monto: string): string {
  return dinero.format(Number(monto));
}

/**
 * "2026-11-26" → un Date a las 00:00 UTC de ese día, para formatearlo CON timeZone "UTC".
 * Ojo: si se formateara en la hora de México, la medianoche UTC sería el día 25 a las 6 p. m.
 */
const fechaUtc = (fecha: string) => {
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(Date.UTC(a!, m! - 1, d!));
};

const fechaCorta = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const fechaLarga = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", timeZone: "UTC" });
const instante = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });

/** "2026-11-26" → "26 nov 2026" (sin desfase por zona horaria). */
export const formatearFecha = (fecha: string) => fechaCorta.format(fechaUtc(fecha));

/** "2026-11-20" → "20 de noviembre" (para el mensaje de WhatsApp). */
export const formatearFechaLarga = (fecha: string) => fechaLarga.format(fechaUtc(fecha));

/** Un instante ("2026-11-27T01:30:00Z") → "26 nov 2026, 7:30 p.m." en la hora del dispositivo. */
export const formatearInstante = (iso: string) => instante.format(new Date(iso));

// ─── Entradas (spec 0024) ───

const diaMes = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "UTC" });
const hora = new Intl.DateTimeFormat("es-MX", { timeStyle: "short" });

/** "2026-12-09" → "9 dic" (sin año ni desfase: en la recepción todo es de estos días). */
export const formatearDiaMes = (fecha: string) => diaMes.format(fechaUtc(fecha)).replace(/\.$/, "");

/** Un instante → "7:15 a.m." en la hora del dispositivo, que es la del gimnasio. */
export const formatearHora = (iso: string) => hora.format(new Date(iso));

/** 42 → "#42": así se anota en la tarjeta de papel. */
export const formatearNumero = (numero: number) => `#${numero}`;

export const ETIQUETA_METODO: Record<MetodoPago, string> = {
  EFECTIVO: "Efectivo",
  TARJETA: "Tarjeta",
  TRANSFERENCIA: "Transferencia",
};

/** 1 → "1 mes", 12 → "12 meses". */
export const formatearDuracion = (meses: number) => (meses === 1 ? "1 mes" : `${meses} meses`);

/** El texto que se precarga en WhatsApp, según el estado del cliente. */
export function mensajeWhatsApp(nombres: string, gimnasio: string, estado: EstadoCliente): string {
  const saludo = `Hola ${nombres.split(" ")[0]}, te escribimos de ${gimnasio}.`;
  if (!estado.fechaFin) return saludo;
  if (estado.estado === "VENCIDO") return `${saludo} Tu membresía venció el ${formatearFechaLarga(estado.fechaFin)}. ¿Quieres renovarla?`;
  if (estado.estado === "POR_VENCER") return `${saludo} Tu membresía vence el ${formatearFechaLarga(estado.fechaFin)}. ¿Quieres renovarla?`;
  return saludo;
}

/** Enlace wa.me: 52 (México) + los 10 dígitos. Abre el chat con el mensaje escrito; se envía a mano. */
export function enlaceWhatsApp(telefono: string, mensaje: string): string {
  return `https://wa.me/52${telefono}?text=${encodeURIComponent(mensaje)}`;
}
