// Tests de integración del repositorio REAL del personal (spec 0018) contra Postgres:
// el JOIN con auth.users, el filtro por gimnasio, la bitácora y el bloqueo del último ADMIN.
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { ConflictError } from "../../src/errors.js";
import { createPersonalRepository } from "../../src/repositories/personal.repository.js";
import { crearGimnasio, crearStaff, prisma } from "./db.js";

const repo = createPersonalRepository(prisma);

let mio: { id: string };
let ajeno: { id: string };

/** Un miembro con su "cuenta de Supabase" (la fila en auth.users con su email). */
async function miembro(gimnasioId: string, datos: { nombre: string; rol: "ADMIN" | "DUENO" | "RECEPCION"; activo?: boolean; email?: string }) {
  const perfil = await crearStaff(gimnasioId, datos);
  if (datos.email) await prisma.$executeRaw`INSERT INTO auth.users (id, email) VALUES (${perfil.id}::uuid, ${datos.email})`;
  return perfil;
}

beforeEach(async () => {
  [mio, ajeno] = await Promise.all([crearGimnasio(), crearGimnasio()]);
});

describe("listar y buscar", () => {
  it("trae el email de auth.users, solo del gimnasio pedido, activos primero", async () => {
    await miembro(mio.id, { nombre: "Zoe", rol: "RECEPCION", email: "zoe@gym.test" });
    await miembro(mio.id, { nombre: "Ana", rol: "ADMIN", activo: false });
    const ajenoMiembro = await miembro(ajeno.id, { nombre: "Secreto", rol: "ADMIN", email: "s@gym.test" });

    const lista = await repo.listar(mio.id);
    expect(lista.map((m) => [m.nombre, m.email, m.activo])).toEqual([
      ["Zoe", "zoe@gym.test", true],
      ["Ana", null, false],
    ]);
    expect(await repo.buscarPorId(mio.id, ajenoMiembro.id)).toBeNull();
  });
});

describe("crear y actualizar", () => {
  it("crear guarda el perfil y una fila CREAR sin email", async () => {
    const actor = await miembro(mio.id, { nombre: "Rosa", rol: "ADMIN" });
    const id = randomUUID();
    await repo.crear(mio.id, { id, nombre: "Luisa", rol: "RECEPCION" }, actor.id);

    expect(await repo.buscarPorId(mio.id, id)).toMatchObject({ nombre: "Luisa", rol: "RECEPCION", activo: true });
    const [fila] = await prisma.bitacoraAuditoria.findMany({ where: { entidad: "perfiles_staff", entidadId: id } });
    expect(fila).toMatchObject({ accion: "CREAR", datosDespues: { nombre: "Luisa", rol: "RECEPCION", activo: true } });
  });

  it("actualizar a alguien de otro gimnasio no cambia nada (false)", async () => {
    const actor = await miembro(mio.id, { nombre: "Rosa", rol: "ADMIN" });
    const otro = await miembro(ajeno.id, { nombre: "Secreto", rol: "RECEPCION" });
    expect(await repo.actualizar(mio.id, otro.id, { actorId: actor.id, antes: {}, despues: { activo: false } })).toBe(false);
    expect((await prisma.perfilStaff.findUniqueOrThrow({ where: { id: otro.id } })).activo).toBe(true);
  });
});

describe("el último ADMIN activo", () => {
  it("no se puede dar de baja ni quitarle el rol", async () => {
    const rosa = await miembro(mio.id, { nombre: "Rosa", rol: "ADMIN" });
    const dueno = await miembro(mio.id, { nombre: "Carlos", rol: "DUENO" });

    await expect(repo.actualizar(mio.id, rosa.id, { actorId: dueno.id, antes: {}, despues: { activo: false } })).rejects.toBeInstanceOf(ConflictError);
    await expect(repo.actualizar(mio.id, rosa.id, { actorId: dueno.id, antes: {}, despues: { rol: "DUENO" } })).rejects.toBeInstanceOf(ConflictError);
    expect((await prisma.perfilStaff.findUniqueOrThrow({ where: { id: rosa.id } })).rol).toBe("ADMIN");
  });

  it("caso 15: dos admins se quitan el rol al mismo tiempo → uno gana y el otro recibe 409", async () => {
    const a = await miembro(mio.id, { nombre: "A", rol: "ADMIN" });
    const b = await miembro(mio.id, { nombre: "B", rol: "ADMIN" });

    const resultados = await Promise.allSettled([
      repo.actualizar(mio.id, b.id, { actorId: a.id, antes: { rol: "ADMIN" }, despues: { rol: "RECEPCION" } }),
      repo.actualizar(mio.id, a.id, { actorId: b.id, antes: { rol: "ADMIN" }, despues: { rol: "RECEPCION" } }),
    ]);

    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const [rechazo] = resultados.filter((r) => r.status === "rejected");
    expect((rechazo as PromiseRejectedResult).reason).toBeInstanceOf(ConflictError);
    const admins = await prisma.perfilStaff.count({ where: { gimnasioId: mio.id, rol: "ADMIN", activo: true } });
    expect(admins).toBe(1);
  });
});
