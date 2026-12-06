// Repositorio de asistencias (spec 0023): la única capa que consulta `asistencias` con Prisma.
// REGLA (ADR 0005): cada método recibe el gimnasioId y lo pone en el WHERE. Sin excepción.
import { Prisma, type PrismaClient } from "../generated/prisma/client.js";
import { aDate, deDate } from "../lib/fechas.js";
import type { Estado } from "./membresia.repository.js";

/** El cliente tal como aparece en una asistencia: lo justo para reconocerlo en recepción. */
export interface ClienteDeAsistencia {
  id: string;
  numero: number;
  nombres: string;
  apellidos: string;
}

export interface Asistencia {
  id: string;
  fecha: string;
  registradaEn: string;
  estadoAlEntrar: Estado;
  cliente: ClienteDeAsistencia;
}

/** Lo que responde el registro: la asistencia y la membresía con la que entró (null si nunca tuvo). */
export interface AsistenciaRegistrada extends Asistencia {
  membresia: { fechaFin: string; diasRestantes: number } | null;
}

/** Lo que puede pasar al registrar. El servicio lo traduce a 201, 404 o 409. */
export type ResultadoRegistro =
  | { tipo: "registrada"; asistencia: AsistenciaRegistrada }
  | { tipo: "no-existe" }
  | { tipo: "ya-registrada"; registradaEn: string };

/** Lo que puede pasar al borrar. El servicio lo traduce a 204, 404 o 409. */
export type ResultadoBorrado = { tipo: "borrada" } | { tipo: "no-existe" } | { tipo: "no-es-de-hoy" };

export interface AsistenciaRepository {
  /** Registra la entrada de HOY (`fecha`, en la zona del gimnasio) con la foto del semáforo. */
  registrar(gimnasioId: string, clienteId: string, datos: { fecha: string; actorId: string }): Promise<ResultadoRegistro>;
  /** Las entradas de un día, la más reciente primero. */
  listar(gimnasioId: string, fecha: string): Promise<Asistencia[]>;
  /** Quita una entrada, solo si es de `hoy`, y lo deja en la bitácora. */
  borrar(gimnasioId: string, id: string, datos: { hoy: string; actorId: string }): Promise<ResultadoBorrado>;
}

const SELECT = {
  id: true,
  fecha: true,
  registradaEn: true,
  estadoAlEntrar: true,
  cliente: { select: { id: true, numero: true, nombres: true, apellidos: true } },
} as const satisfies Prisma.AsistenciaSelect;

type Fila = Prisma.AsistenciaGetPayload<{ select: typeof SELECT }>;

function aAsistencia({ fecha, registradaEn, estadoAlEntrar, ...resto }: Fila): Asistencia {
  // estado_al_entrar es text con CHECK en la BD: solo puede traer uno de los cuatro valores
  return { ...resto, fecha: deDate(fecha), registradaEn: registradaEn.toISOString(), estadoAlEntrar: estadoAlEntrar as Estado };
}

/** El cliente con su semáforo actual, de la vista v_estado_clientes (la única fuente de la regla). */
interface FilaEstado extends ClienteDeAsistencia {
  estado: Estado;
  fechaFin: string | null;
  diasRestantes: number | null;
}

/** P2002 = violación de UNIQUE: aquí, (cliente_id, fecha). Dos clics al mismo tiempo. */
function esDuplicada(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export function createAsistenciaRepository(prisma: PrismaClient): AsistenciaRepository {
  const yaRegistrada = (clienteId: string, fecha: string) =>
    prisma.asistencia.findUnique({ where: { clienteId_fecha: { clienteId, fecha: aDate(fecha) } }, select: { registradaEn: true } });

  return {
    async registrar(gimnasioId, clienteId, { fecha, actorId }) {
      // La vista ya excluye a los bloqueados; el filtro por gimnasio va escrito, como en todas partes.
      const [cliente] = await prisma.$queryRaw<FilaEstado[]>`
        SELECT c.id, c.numero, c.nombres, c.apellidos,
               v.estado, v.fecha_fin::text AS "fechaFin", v.dias_restantes::int AS "diasRestantes"
        FROM clientes c JOIN v_estado_clientes v ON v.cliente_id = c.id
        WHERE c.id = ${clienteId}::uuid AND c.gimnasio_id = ${gimnasioId}::uuid AND c.estado_registro = 'ACTIVO'`;
      if (!cliente) return { tipo: "no-existe" };

      // Comprobación amable (responde la hora de la primera). El UNIQUE de la BD es la última barrera.
      const previa = await yaRegistrada(clienteId, fecha);
      if (previa) return { tipo: "ya-registrada", registradaEn: previa.registradaEn.toISOString() };

      const { estado, fechaFin, diasRestantes, ...datosCliente } = cliente;
      try {
        const fila = await prisma.asistencia.create({
          data: { gimnasioId, clienteId, fecha: aDate(fecha), registradaPorId: actorId, estadoAlEntrar: estado },
          select: SELECT,
        });
        const membresia = fechaFin === null || diasRestantes === null ? null : { fechaFin, diasRestantes };
        return { tipo: "registrada", asistencia: { ...aAsistencia(fila), cliente: datosCliente, membresia } };
      } catch (error) {
        if (!esDuplicada(error)) throw error;
        // Otro clic ganó entre la comprobación y el INSERT: respondemos como si ya estuviera.
        const ganadora = await yaRegistrada(clienteId, fecha);
        return { tipo: "ya-registrada", registradaEn: ganadora?.registradaEn.toISOString() ?? new Date().toISOString() };
      }
    },

    async listar(gimnasioId, fecha) {
      const filas = await prisma.asistencia.findMany({
        where: { gimnasioId, fecha: aDate(fecha) },
        orderBy: [{ registradaEn: "desc" }, { id: "asc" }],
        select: SELECT,
      });
      return filas.map(aAsistencia);
    },

    async borrar(gimnasioId, id, { hoy, actorId }) {
      return prisma.$transaction(async (tx) => {
        const fila = await tx.asistencia.findFirst({
          where: { id, gimnasioId },
          select: { ...SELECT, clienteId: true, registradaPorId: true },
        });
        if (!fila) return { tipo: "no-existe" } as const;
        if (deDate(fila.fecha) !== hoy) return { tipo: "no-es-de-hoy" } as const;

        await tx.asistencia.delete({ where: { id } });
        // Borrar sí queda en la bitácora: es lo que alguien podría usar para esconder una entrada.
        const { clienteId, registradaPorId, estadoAlEntrar } = fila;
        await tx.bitacoraAuditoria.create({
          data: {
            gimnasioId,
            actorId,
            accion: "BORRAR",
            entidad: "asistencias",
            entidadId: id,
            datosAntes: { clienteId, fecha: hoy, registradaEn: fila.registradaEn.toISOString(), registradaPorId, estadoAlEntrar },
          },
        });
        return { tipo: "borrada" } as const;
      });
    },
  };
}
