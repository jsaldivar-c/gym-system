// La forma de las asistencias tal como las manda la API (spec 0023).
import type { Cliente, Estado } from "../clientes/tipos";

export type ClienteDeAsistencia = Pick<Cliente, "id" | "numero" | "nombres" | "apellidos">;

/** Una fila de GET /asistencias. */
export interface Asistencia {
  id: string;
  fecha: string;
  /** Un instante en UTC. */
  registradaEn: string;
  /** La "foto" del semáforo al entrar: no cambia aunque el cliente pague después. */
  estadoAlEntrar: Estado;
  cliente: ClienteDeAsistencia;
}

/** La respuesta 201 de POST /clientes/:id/asistencias. */
export interface AsistenciaRegistrada extends Asistencia {
  /** null si nunca ha tenido membresía. `diasRestantes` es negativo si ya venció. */
  membresia: { fechaFin: string; diasRestantes: number } | null;
}

export interface ListaAsistencias {
  data: Asistencia[];
  meta: { fecha: string; total: number };
}

/** Lo que pasó al intentar registrar una entrada, ya traducido de la respuesta HTTP. */
export type ResultadoEntrada =
  | { tipo: "registrada"; asistencia: AsistenciaRegistrada }
  | { tipo: "ya-registrada"; cliente: ClienteDeAsistencia; registradaEn: string }
  | { tipo: "no-disponible" }
  | { tipo: "error" };
