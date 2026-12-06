// Repositorio de asistencias EN MEMORIA para los tests (spec 0023): imita las reglas del real
// (filtro por gimnasio, solo clientes activos, una entrada por día, borrar solo hoy y bitácora).
// Las consultas reales se prueban en tests/integration/asistencia.repository.test.ts.
import { randomUUID } from "node:crypto";
import type { Asistencia, AsistenciaRepository } from "../../src/repositories/asistencia.repository.js";
import type { EstadoCliente } from "../../src/repositories/membresia.repository.js";
import type { FilaCliente } from "./cliente-repository.fake.js";
import { SIN_MEMBRESIA } from "./cliente-repository.fake.js";

export interface FilaAsistencia extends Asistencia {
  gimnasioId: string;
  registradaPorId: string;
}

export interface BorradoEnBitacora {
  gimnasioId: string;
  actorId: string;
  accion: "BORRAR";
  entidad: "asistencias";
  entidadId: string;
}

/**
 * `clientes`: los mismos que el repositorio falso de clientes (con número y estado de registro).
 * `estados`: el semáforo de cada cliente, como si viniera de la vista. `ahora`: la hora de registro.
 */
export function crearAsistenciaRepositoryFalso(
  clientes: FilaCliente[] = [],
  estados: Record<string, EstadoCliente> = {},
  { inicial = [], ahora = () => new Date() }: { inicial?: FilaAsistencia[]; ahora?: () => Date } = {},
) {
  const filas: FilaAsistencia[] = inicial.map((f) => ({ ...f }));
  const bitacora: BorradoEnBitacora[] = [];

  const aAsistencia = ({ gimnasioId: _g, registradaPorId: _r, ...asistencia }: FilaAsistencia): Asistencia => asistencia;

  const repo: AsistenciaRepository = {
    async registrar(gimnasioId, clienteId, { fecha, actorId }) {
      const cliente = clientes.find((c) => c.id === clienteId && c.gimnasioId === gimnasioId && c.estadoRegistro === "ACTIVO");
      if (!cliente) return { tipo: "no-existe" };

      // Imita el UNIQUE(cliente_id, fecha)
      const previa = filas.find((f) => f.cliente.id === clienteId && f.fecha === fecha);
      if (previa) return { tipo: "ya-registrada", registradaEn: previa.registradaEn };

      const { estado, fechaFin, diasRestantes } = estados[clienteId] ?? SIN_MEMBRESIA;
      const fila: FilaAsistencia = {
        id: randomUUID(),
        gimnasioId,
        registradaPorId: actorId,
        fecha,
        registradaEn: ahora().toISOString(),
        estadoAlEntrar: estado,
        cliente: { id: cliente.id, numero: cliente.numero, nombres: cliente.nombres, apellidos: cliente.apellidos },
      };
      filas.push(fila);
      const membresia = fechaFin === null || diasRestantes === null ? null : { fechaFin, diasRestantes };
      return { tipo: "registrada", asistencia: { ...aAsistencia(fila), membresia } };
    },

    async listar(gimnasioId, fecha) {
      return filas
        .filter((f) => f.gimnasioId === gimnasioId && f.fecha === fecha)
        .sort((a, b) => b.registradaEn.localeCompare(a.registradaEn) || a.id.localeCompare(b.id))
        .map(aAsistencia);
    },

    async borrar(gimnasioId, id, { hoy, actorId }) {
      const i = filas.findIndex((f) => f.id === id && f.gimnasioId === gimnasioId);
      if (i === -1) return { tipo: "no-existe" };
      if (filas[i]!.fecha !== hoy) return { tipo: "no-es-de-hoy" };
      filas.splice(i, 1);
      bitacora.push({ gimnasioId, actorId, accion: "BORRAR", entidad: "asistencias", entidadId: id });
      return { tipo: "borrada" };
    },
  };

  return { repo, filas, bitacora };
}
