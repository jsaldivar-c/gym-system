// Servicio de asistencias (spec 0023): reglas de negocio del check-in. No sabe nada de Express ni de Prisma.
import type { AuthContext } from "../auth/roles.js";
import { ConflictError, NotFoundError } from "../errors.js";
import { esUuid } from "../lib/validation.js";
import type { Asistencia, AsistenciaRegistrada, AsistenciaRepository } from "../repositories/asistencia.repository.js";

export interface AsistenciaService {
  /** `hoy` = la fecha del gimnasio. Un vencido SÍ se registra: recepción decide (spec 0023). */
  registrar(auth: AuthContext, clienteId: string, hoy: string): Promise<AsistenciaRegistrada>;
  listar(auth: AuthContext, fecha: string): Promise<Asistencia[]>;
  borrar(auth: AuthContext, id: string, hoy: string): Promise<void>;
}

/** La hora de la primera entrada viaja en el 409 para que recepción la muestre ("ya entró a las 7:15"). */
const yaRegistrada = (registradaEn: string) =>
  new ConflictError("Ya registró su entrada hoy", { codigo: "YA_REGISTRADA", registradaEn });

export function createAsistenciaService(repo: AsistenciaRepository): AsistenciaService {
  return {
    async registrar(auth, clienteId, hoy) {
      // Un id que no es UUID no puede existir: 404 sin consultar la BD.
      if (!esUuid(clienteId)) throw new NotFoundError("Cliente");
      const resultado = await repo.registrar(auth.gimnasioId, clienteId, { fecha: hoy, actorId: auth.userId });
      if (resultado.tipo === "no-existe") throw new NotFoundError("Cliente");
      if (resultado.tipo === "ya-registrada") throw yaRegistrada(resultado.registradaEn);
      return resultado.asistencia;
    },

    listar(auth, fecha) {
      return repo.listar(auth.gimnasioId, fecha);
    },

    async borrar(auth, id, hoy) {
      if (!esUuid(id)) throw new NotFoundError("Asistencia");
      const resultado = await repo.borrar(auth.gimnasioId, id, { hoy, actorId: auth.userId });
      if (resultado.tipo === "no-existe") throw new NotFoundError("Asistencia");
      // El historial no se reescribe: solo se corrigen errores del mismo día.
      if (resultado.tipo === "no-es-de-hoy") throw new ConflictError("Solo se pueden quitar entradas de hoy", { codigo: "NO_ES_DE_HOY" });
    },
  };
}
