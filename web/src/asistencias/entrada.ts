// Lógica de la pantalla Entradas (spec 0024), sin React: qué decir después de registrar a alguien.
// Al ser funciones puras se prueban con un simple expect, sin montar la pantalla.
import { queryOptions } from "@tanstack/react-query";
import { ApiError, campoDe, type ApiClient } from "../api/api-client";
import { formatearDiaMes, formatearHora, formatearNumero, nombreNatural } from "../clientes/formato";
import type { ClienteDeAsistencia, ListaAsistencias, ResultadoEntrada } from "./tipos";

/** Las entradas de hoy. La pantalla y quien registra o quita comparten esta llave de la caché. */
export function consultaEntradasDeHoy(api: ApiClient) {
  return queryOptions({
    queryKey: ["asistencias", "hoy"],
    queryFn: () => api.get<ListaAsistencias>("/asistencias"),
    // Puede haber una computadora y una tablet registrando a la vez: cada minuto se ponen al día.
    refetchInterval: 60_000,
  });
}

/** Traduce el error de POST /clientes/:id/asistencias a lo que pasó, para el negocio. */
export function resultadoDeError(error: unknown, cliente: ClienteDeAsistencia): ResultadoEntrada {
  if (error instanceof ApiError && error.status === 409 && campoDe(error, "codigo") === "YA_REGISTRADA") {
    const registradaEn = campoDe(error, "registradaEn");
    if (registradaEn) return { tipo: "ya-registrada", cliente, registradaEn };
  }
  if (error instanceof ApiError && error.status === 404) return { tipo: "no-disponible" };
  return { tipo: "error" };
}

/** El tono pinta la tarjeta del resultado. Siempre va con texto e ícono: el color nunca va solo. */
export type Tono = "activo" | "porVencer" | "vencido" | "sinMembresia" | "neutro" | "error";

export interface Descripcion {
  tono: Tono;
  /** "Ana López García #42", o el mensaje completo si no hay cliente que nombrar. */
  titulo: string;
  detalle: string | null;
  /** Si va el botón "Cobrar ahora" (vencidos y sin membresía), con el id del cliente. */
  cobrarA: string | null;
}

const dias = (n: number) => (n === 1 ? "1 día" : `${n} días`);
const quien = (c: ClienteDeAsistencia) => `${nombreNatural(c)} ${formatearNumero(c.numero)}`;

export function describirEntrada(resultado: ResultadoEntrada): Descripcion {
  switch (resultado.tipo) {
    case "registrada": {
      const { cliente, estadoAlEntrar, membresia } = resultado.asistencia;
      const titulo = quien(cliente);
      if (estadoAlEntrar === "SIN_MEMBRESIA" || !membresia) {
        return { tono: "sinMembresia", titulo, detalle: "Sin membresía: todavía no ha pagado", cobrarA: cliente.id };
      }
      const { fechaFin, diasRestantes } = membresia;
      const fecha = formatearDiaMes(fechaFin);
      if (estadoAlEntrar === "VENCIDO") {
        return { tono: "vencido", titulo, detalle: `Vencido: venció el ${fecha} (hace ${dias(-diasRestantes)})`, cobrarA: cliente.id };
      }
      const cuando = diasRestantes === 0 ? "vence hoy" : `vence el ${fecha} (en ${dias(diasRestantes)})`;
      return estadoAlEntrar === "POR_VENCER"
        ? { tono: "porVencer", titulo, detalle: `Por vencer: ${cuando}`, cobrarA: null }
        : { tono: "activo", titulo, detalle: `Activo: ${cuando}`, cobrarA: null };
    }
    case "ya-registrada":
      return {
        tono: "neutro",
        titulo: `${nombreNatural(resultado.cliente)} ya registró su entrada hoy a las ${formatearHora(resultado.registradaEn)}`,
        detalle: null,
        cobrarA: null,
      };
    case "no-disponible":
      return { tono: "error", titulo: "Este cliente ya no está disponible (pudo haber sido bloqueado).", detalle: null, cobrarA: null };
    case "error":
      return {
        tono: "error",
        titulo: "No pudimos registrar la entrada. Revisa tu conexión e inténtalo de nuevo.",
        detalle: null,
        cobrarA: null,
      };
  }
}
