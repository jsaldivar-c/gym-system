// Servicio del personal: reglas de negocio de la spec 0018. No sabe nada de Express, Prisma ni Supabase.
import type { AuthAdmin } from "../auth/auth-admin.js";
import type { AuthContext } from "../auth/roles.js";
import { ConflictError, ForbiddenError, NotFoundError, ServicioExternoError } from "../errors.js";
import { esUuid } from "../lib/validation.js";
import type { CamposMiembro, Miembro, PersonalRepository } from "../repositories/personal.repository.js";
import type { ActualizarPersonalInput, InvitarInput } from "../schemas/personal.schema.js";

export interface PersonalService {
  listar(auth: AuthContext): Promise<Miembro[]>;
  invitar(auth: AuthContext, datos: InvitarInput): Promise<Miembro>;
  actualizar(auth: AuthContext, id: string, datos: ActualizarPersonalInput): Promise<Miembro>;
}

type Logger = Pick<Console, "error">;

export function createPersonalService({
  repo,
  authAdmin,
  logger = console,
}: {
  repo: PersonalRepository;
  authAdmin: AuthAdmin;
  logger?: Logger;
}): PersonalService {
  async function obtener(auth: AuthContext, id: string): Promise<Miembro> {
    const miembro = esUuid(id) ? await repo.buscarPorId(auth.gimnasioId, id) : null;
    if (!miembro) throw new NotFoundError("Miembro del personal");
    return miembro;
  }

  return {
    listar: (auth) => repo.listar(auth.gimnasioId),

    async invitar(auth, { nombre, email, rol }) {
      // Nadie reparte más permisos de los que tiene: un DUENO no crea ADMIN.
      if (auth.rol !== "ADMIN" && rol === "ADMIN") throw new ForbiddenError("un DUENO no puede invitar a un ADMIN");

      const invitacion = await authAdmin.invitar(email);
      // Mensaje genérico: no decimos si el correo es de este gimnasio o de otro.
      if (!invitacion.ok && invitacion.motivo === "email-ocupado") throw new ConflictError("Ese correo ya tiene una cuenta.");
      if (!invitacion.ok) throw new ServicioExternoError(`invitar en Supabase Auth: ${invitacion.detalle ?? "sin detalle"}`);

      try {
        await repo.crear(auth.gimnasioId, { id: invitacion.id, nombre, rol }, auth.userId);
      } catch (error) {
        // El usuario ya existe en Supabase pero sin perfil: lo borramos para no dejar una cuenta a medias.
        // (Si se quedara, el correo quedaría "ocupado" y no se podría volver a invitar.)
        await authAdmin.borrar(invitacion.id).catch((e: unknown) => logger.error("[personal] no se pudo deshacer la invitación", e));
        throw error;
      }
      return { id: invitacion.id, nombre, email, rol, activo: true };
    },

    async actualizar(auth, id, datos) {
      const actual = await obtener(auth, id);

      // Solo lo que de verdad cambia: eso se valida y se guarda en la bitácora.
      const antes: Partial<CamposMiembro> = {};
      const despues: Partial<CamposMiembro> = {};
      for (const campo of ["nombre", "rol", "activo"] as const) {
        if (datos[campo] !== undefined && datos[campo] !== actual[campo]) {
          Object.assign(antes, { [campo]: actual[campo] });
          Object.assign(despues, { [campo]: datos[campo] });
        }
      }
      if (Object.keys(despues).length === 0) return actual;

      const tocaPermisos = despues.rol !== undefined || despues.activo !== undefined;
      if (auth.rol !== "ADMIN" && (actual.rol === "ADMIN" || despues.rol === "ADMIN")) {
        throw new ForbiddenError("un DUENO no puede dar el rol ADMIN ni cambiar a un ADMIN");
      }
      if (id === auth.userId && tocaPermisos) throw new ConflictError("No puedes cambiar tu propio rol ni darte de baja.");

      // La regla del último ADMIN activo se revisa dentro de la transacción (ahí está el bloqueo).
      const existe = await repo.actualizar(auth.gimnasioId, id, { actorId: auth.userId, antes, despues });
      if (!existe) throw new NotFoundError("Miembro del personal");
      return { ...actual, ...despues };
    },
  };
}
