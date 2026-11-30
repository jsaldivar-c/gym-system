// Dobles de prueba de la spec 0018: el repositorio del personal en memoria y un AuthAdmin que no manda correos.
// La regla del último ADMIN también vive aquí (en la BD real la prueba el test de integración, con su bloqueo).
import { vi } from "vitest";
import type { AuthAdmin, ResultadoInvitar } from "../../src/auth/auth-admin.js";
import { ConflictError } from "../../src/errors.js";
import { SIN_ADMIN, type Miembro, type PersonalRepository } from "../../src/repositories/personal.repository.js";

export type MiembroEnBd = Miembro & { gimnasioId: string };

export function crearPersonalRepositoryFalso(iniciales: MiembroEnBd[] = []) {
  const filas = iniciales.map((f) => ({ ...f }));
  const bitacora: { accion: string; entidadId: string; antes?: unknown; despues: unknown }[] = [];
  const sinGimnasio = ({ gimnasioId: _, ...m }: MiembroEnBd): Miembro => m;

  const repo: PersonalRepository = {
    async listar(gimnasioId) {
      return filas
        .filter((f) => f.gimnasioId === gimnasioId)
        .sort((a, b) => Number(b.activo) - Number(a.activo) || a.nombre.localeCompare(b.nombre))
        .map(sinGimnasio);
    },
    async buscarPorId(gimnasioId, id) {
      const fila = filas.find((f) => f.id === id && f.gimnasioId === gimnasioId);
      return fila ? sinGimnasio(fila) : null;
    },
    async crear(gimnasioId, { id, nombre, rol }) {
      // El email lo "tiene Supabase": el fake lo deja en null hasta que el test lo ponga.
      filas.push({ id, gimnasioId, nombre, rol, activo: true, email: null });
      bitacora.push({ accion: "CREAR", entidadId: id, despues: { nombre, rol, activo: true } });
    },
    async actualizar(gimnasioId, id, { antes, despues }) {
      const fila = filas.find((f) => f.id === id && f.gimnasioId === gimnasioId);
      if (!fila) return false;
      const pierdeAdmin = (despues.rol !== undefined && despues.rol !== "ADMIN") || despues.activo === false;
      const admins = filas.filter((f) => f.gimnasioId === gimnasioId && f.rol === "ADMIN" && f.activo);
      if (pierdeAdmin && admins.some((a) => a.id === id) && admins.length <= 1) throw new ConflictError(SIN_ADMIN);
      Object.assign(fila, despues);
      bitacora.push({ accion: "ACTUALIZAR", entidadId: id, antes, despues });
      return true;
    },
  };
  return { repo, filas, bitacora };
}

/** Un AuthAdmin falso. `invitar` responde lo que digas; por defecto, un usuario nuevo con id fijo. */
export function crearAuthAdminFalso(respuesta: ResultadoInvitar = { ok: true, id: "b0000000-0000-4000-8000-0000000000aa" }) {
  return {
    invitar: vi.fn<AuthAdmin["invitar"]>(async () => respuesta),
    borrar: vi.fn<AuthAdmin["borrar"]>(async () => {}),
  } satisfies AuthAdmin;
}
