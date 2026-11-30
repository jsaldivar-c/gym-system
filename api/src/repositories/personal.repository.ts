// Repositorio del personal (spec 0018): perfiles_staff + el email, que vive en auth.users de Supabase.
// REGLA (ADR 0005): cada método recibe el gimnasioId y lo pone en el WHERE.
import type { Rol } from "../auth/roles.js";
import { ConflictError } from "../errors.js";
import { Prisma, type PrismaClient } from "../generated/prisma/client.js";

export interface Miembro {
  id: string;
  nombre: string;
  email: string | null;
  rol: Rol;
  activo: boolean;
}

export type CamposMiembro = Pick<Miembro, "nombre" | "rol" | "activo">;

export interface AuditoriaMiembro {
  actorId: string;
  antes: Partial<CamposMiembro>;
  despues: Partial<CamposMiembro>;
}

export interface PersonalRepository {
  listar(gimnasioId: string): Promise<Miembro[]>;
  buscarPorId(gimnasioId: string, id: string): Promise<Miembro | null>;
  /** Crea el perfil del usuario que Supabase acaba de crear. El email ya vive en auth.users. */
  crear(gimnasioId: string, datos: { id: string; nombre: string; rol: Rol }, actorId: string): Promise<void>;
  /**
   * Aplica el cambio con su bitácora. Si deja al gimnasio sin ADMIN activo, lanza ConflictError.
   * Devuelve false si el miembro no existe en ESE gimnasio.
   */
  actualizar(gimnasioId: string, id: string, auditoria: AuditoriaMiembro): Promise<boolean>;
}

export const SIN_ADMIN = "El gimnasio necesita al menos un administrador activo.";

/** El email sale de auth.users (la tabla de Supabase Auth) con un JOIN: no hace falta llamar a la API de Supabase. */
const consultar = (prisma: PrismaClient | Prisma.TransactionClient, gimnasioId: string, id?: string) =>
  prisma.$queryRaw<Miembro[]>`
    SELECT p.id::text, p.nombre, u.email, p.rol::text AS rol, p.activo
    FROM perfiles_staff p
    LEFT JOIN auth.users u ON u.id = p.id
    WHERE p.gimnasio_id = ${gimnasioId}::uuid
      ${id ? Prisma.sql`AND p.id = ${id}::uuid` : Prisma.empty}
    ORDER BY p.activo DESC, p.nombre ASC`;

export function createPersonalRepository(prisma: PrismaClient): PersonalRepository {
  return {
    listar: (gimnasioId) => consultar(prisma, gimnasioId),

    async buscarPorId(gimnasioId, id) {
      const [miembro] = await consultar(prisma, gimnasioId, id);
      return miembro ?? null;
    },

    async crear(gimnasioId, { id, nombre, rol }, actorId) {
      await prisma.$transaction(async (tx) => {
        await tx.perfilStaff.create({ data: { id, gimnasioId, nombre, rol } });
        await tx.bitacoraAuditoria.create({
          data: {
            gimnasioId,
            actorId,
            accion: "CREAR",
            entidad: "perfiles_staff",
            entidadId: id,
            // Sin email: la bitácora guarda lo de negocio (nombre, rol, activo), no el correo.
            datosDespues: { nombre, rol, activo: true },
          },
        });
      });
    },

    async actualizar(gimnasioId, id, { actorId, antes, despues }) {
      return prisma.$transaction(async (tx) => {
        // ¿Este cambio le quita a alguien ser "ADMIN activo"? Solo entonces hay que contar admins.
        const pierdeAdmin = (despues.rol !== undefined && despues.rol !== "ADMIN") || despues.activo === false;
        if (pierdeAdmin) {
          // FOR UPDATE bloquea las filas de los ADMIN activos hasta que termine la transacción.
          // Si otro admin intenta lo mismo a la vez, espera aquí y luego ve el resultado ya actualizado:
          // así dos admins no pueden quitarse el rol mutuamente y dejar el gimnasio sin ninguno.
          const admins = await tx.$queryRaw<{ id: string }[]>`
            SELECT id::text FROM perfiles_staff
            WHERE gimnasio_id = ${gimnasioId}::uuid AND rol = 'ADMIN' AND activo
            FOR UPDATE`;
          if (admins.some((a) => a.id === id) && admins.length <= 1) throw new ConflictError(SIN_ADMIN);
        }

        const { count } = await tx.perfilStaff.updateMany({ where: { id, gimnasioId }, data: despues });
        if (count === 0) return false;

        await tx.bitacoraAuditoria.create({
          data: { gimnasioId, actorId, accion: "ACTUALIZAR", entidad: "perfiles_staff", entidadId: id, datosAntes: antes, datosDespues: despues },
        });
        return true;
      });
    },
  };
}
