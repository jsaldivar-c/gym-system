// Tests de la spec 0018 (docs/specs/0018-api-personal.md): usuarios del personal.
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { crearAuthAdminFalso, crearPersonalRepositoryFalso, type MiembroEnBd } from "./fakes/personal.fake.js";
import { crearAppDePrueba, crearClaves, firmarToken, GIMNASIO, OTRO_GIMNASIO, USUARIOS } from "./helpers.js";

const AJENO = "6f1c0000-0000-4000-8000-000000000099";
const NUEVO = "b0000000-0000-4000-8000-0000000000aa";

/** Los mismos usuarios con los que firmamos tokens, más alguien de otro gimnasio. */
function personalInicial(): MiembroEnBd[] {
  const m = (u: typeof USUARIOS.admin, email: string): MiembroEnBd => ({
    id: u.id,
    gimnasioId: GIMNASIO.id,
    nombre: u.nombre,
    email,
    rol: u.rol,
    activo: u.activo,
  });
  return [
    m(USUARIOS.admin, "rosa@gym.test"),
    m(USUARIOS.dueno, "carlos@gym.test"),
    m(USUARIOS.recepcion, "ana@gym.test"),
    m(USUARIOS.inactivo, "ex@gym.test"),
    { id: AJENO, gimnasioId: OTRO_GIMNASIO.id, nombre: "Secreto Norte", email: "norte@gym.test", rol: "ADMIN", activo: true },
  ];
}

let claves: Awaited<ReturnType<typeof crearClaves>>;
const tokens = {} as Record<"admin" | "dueno" | "recepcion", string>;

beforeAll(async () => {
  claves = await crearClaves();
  tokens.admin = await firmarToken(claves, { sub: USUARIOS.admin.id });
  tokens.dueno = await firmarToken(claves, { sub: USUARIOS.dueno.id });
  tokens.recepcion = await firmarToken(claves, { sub: USUARIOS.recepcion.id });
});

let bd: ReturnType<typeof crearPersonalRepositoryFalso>;
let authAdmin: ReturnType<typeof crearAuthAdminFalso>;
let app: ReturnType<typeof crearAppDePrueba>["app"];
let logger: ReturnType<typeof crearAppDePrueba>["logger"];

function montar(admin = crearAuthAdminFalso()) {
  authAdmin = admin;
  ({ app, logger } = crearAppDePrueba({ keys: claves.jwks, personalRepository: bd.repo, authAdmin }));
}

beforeEach(() => {
  bd = crearPersonalRepositoryFalso(personalInicial());
  montar();
});

const como = (quien: keyof typeof tokens) => ({
  get: (url: string) => request(app).get(url).set("Authorization", `Bearer ${tokens[quien]}`),
  post: (url: string, body: unknown) => request(app).post(url).set("Authorization", `Bearer ${tokens[quien]}`).send(body as object),
  patch: (url: string, body: unknown) => request(app).patch(url).set("Authorization", `Bearer ${tokens[quien]}`).send(body as object),
});

const campos400 = (res: request.Response) => (res.body.detalles as { campo: string }[]).map((d) => d.campo);
const INVITACION = { nombre: "  Luisa   Pérez ", email: " Luisa@Correo.COM ", rol: "RECEPCION" };

describe("GET /staff", () => {
  it("1. ADMIN ve solo su gimnasio, con email, activos primero; sin caché", async () => {
    const res = await como("admin").get("/staff");
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body.data.map((m: { nombre: string }) => m.nombre)).toEqual(["Ana López", "Carlos Ruiz", "Rosa Méndez", "Ex Empleado"]);
    expect(res.body.data[0]).toEqual({ id: USUARIOS.recepcion.id, nombre: "Ana López", email: "ana@gym.test", rol: "RECEPCION", activo: true });
    expect(JSON.stringify(res.body)).not.toContain("Secreto Norte");
  });

  it("2. RECEPCION → 403 en todas las rutas", async () => {
    expect((await como("recepcion").get("/staff")).status).toBe(403);
    expect((await como("recepcion").post("/staff", INVITACION)).status).toBe(403);
    expect((await como("recepcion").patch(`/staff/${USUARIOS.inactivo.id}`, { activo: true })).status).toBe(403);
    expect(authAdmin.invitar).not.toHaveBeenCalled();
  });
});

describe("POST /staff (invitar)", () => {
  it("3. invita: email en minúsculas, perfil creado y fila CREAR sin email", async () => {
    const res = await como("admin").post("/staff", INVITACION);

    expect(res.status).toBe(201);
    expect(res.headers["location"]).toBe(`/staff/${NUEVO}`);
    expect(res.body).toEqual({ id: NUEVO, nombre: "Luisa Pérez", email: "luisa@correo.com", rol: "RECEPCION", activo: true });
    expect(authAdmin.invitar).toHaveBeenCalledWith("luisa@correo.com");
    expect(bd.filas.find((f) => f.id === NUEVO)).toMatchObject({ gimnasioId: GIMNASIO.id, rol: "RECEPCION" });
    expect(bd.bitacora.at(-1)).toEqual({ accion: "CREAR", entidadId: NUEVO, despues: { nombre: "Luisa Pérez", rol: "RECEPCION", activo: true } });
  });

  it("2b. DUENO invita a una RECEPCION → 201", async () => {
    expect((await como("dueno").post("/staff", INVITACION)).status).toBe(201);
  });

  it("2c. DUENO no puede invitar a un ADMIN → 403, sin llamar a Supabase", async () => {
    const res = await como("dueno").post("/staff", { ...INVITACION, rol: "ADMIN" });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "Forbidden" });
    expect(authAdmin.invitar).not.toHaveBeenCalled();
  });

  it("4. datos inválidos o campos extra → 400 con cada campo", async () => {
    const res = await como("admin").post("/staff", { nombre: " ", email: "no-es-email", rol: "JEFE", gimnasioId: OTRO_GIMNASIO.id });
    expect(res.status).toBe(400);
    expect(campos400(res).sort()).toEqual(["email", "gimnasioId", "nombre", "rol"]);
    expect(authAdmin.invitar).not.toHaveBeenCalled();
  });

  it("5. el correo ya tiene cuenta → 409 genérico, sin perfil nuevo", async () => {
    montar(crearAuthAdminFalso({ ok: false, motivo: "email-ocupado" }));
    const res = await como("admin").post("/staff", INVITACION);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Conflict", mensaje: "Ese correo ya tiene una cuenta." });
    expect(bd.filas).toHaveLength(5);
  });

  it("6. Supabase falla → 502, sin perfil nuevo", async () => {
    montar(crearAuthAdminFalso({ ok: false, motivo: "fallo", detalle: "500 unexpected_failure" }));
    const res = await como("admin").post("/staff", INVITACION);
    expect(res.status).toBe(502);
    expect(res.body).toEqual({ error: "Bad Gateway" });
    expect(bd.filas).toHaveLength(5);
  });

  it("7. falla el perfil → se borra el usuario recién creado en Supabase (500)", async () => {
    bd.repo.crear = async () => {
      throw new Error("la BD se cayó");
    };
    const res = await como("admin").post("/staff", INVITACION);
    expect(res.status).toBe(500);
    expect(authAdmin.borrar).toHaveBeenCalledWith(NUEVO);
  });
});

describe("PATCH /staff/:id", () => {
  it("8. ADMIN cambia el rol de otro → 200 y bitácora solo con el rol", async () => {
    const res = await como("admin").patch(`/staff/${USUARIOS.recepcion.id}`, { rol: "DUENO", nombre: "Ana López" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ rol: "DUENO", email: "ana@gym.test" });
    expect(bd.bitacora.at(-1)).toEqual({ accion: "ACTUALIZAR", entidadId: USUARIOS.recepcion.id, antes: { rol: "RECEPCION" }, despues: { rol: "DUENO" } });
  });

  it("9. dar de baja a otro → 200 con activo: false", async () => {
    const res = await como("dueno").patch(`/staff/${USUARIOS.recepcion.id}`, { activo: false });
    expect(res.status).toBe(200);
    expect(bd.filas.find((f) => f.id === USUARIOS.recepcion.id)?.activo).toBe(false);
  });

  it("10. nadie se cambia su propio rol ni se da de baja; su nombre sí", async () => {
    const rol = await como("dueno").patch(`/staff/${USUARIOS.dueno.id}`, { rol: "RECEPCION" });
    const baja = await como("admin").patch(`/staff/${USUARIOS.admin.id}`, { activo: false });
    expect(rol.status).toBe(409);
    expect(rol.body.mensaje).toBe("No puedes cambiar tu propio rol ni darte de baja.");
    expect(baja.status).toBe(409);

    const nombre = await como("dueno").patch(`/staff/${USUARIOS.dueno.id}`, { nombre: "Carlos Ruiz Díaz" });
    expect(nombre.status).toBe(200);
  });

  it("2c. DUENO no puede dar ADMIN ni cambiar a un ADMIN → 403 y no cambia nada", async () => {
    expect((await como("dueno").patch(`/staff/${USUARIOS.recepcion.id}`, { rol: "ADMIN" })).status).toBe(403);
    expect((await como("dueno").patch(`/staff/${USUARIOS.admin.id}`, { activo: false })).status).toBe(403);
    expect((await como("dueno").patch(`/staff/${USUARIOS.admin.id}`, { nombre: "Otra" })).status).toBe(403);
    expect(bd.bitacora).toHaveLength(0);
  });

  it("11. el último ADMIN activo no puede perder el rol (aunque lo haga otro admin)", async () => {
    // Un segundo admin para poder intentarlo sin chocar con la regla de "uno mismo".
    const segundo = { id: "6f1c0000-0000-4000-8000-000000000010", gimnasioId: GIMNASIO.id, nombre: "Beto", email: null, rol: "ADMIN" as const, activo: true };
    bd.filas.push(segundo);
    // Con dos, quitarle el rol al segundo sí se puede…
    expect((await como("admin").patch(`/staff/${segundo.id}`, { rol: "RECEPCION" })).status).toBe(200);
    // …y ya con uno solo (Rosa), el repositorio lo impide aunque la petición fuera válida.
    const sinAdmins = await bd.repo.actualizar(GIMNASIO.id, USUARIOS.admin.id, { actorId: segundo.id, antes: {}, despues: { activo: false } }).catch((e: Error) => e.message);
    expect(sinAdmins).toBe("El gimnasio necesita al menos un administrador activo.");
  });

  it("12. alguien de otro gimnasio o un id que no es UUID → 404", async () => {
    expect((await como("admin").patch(`/staff/${AJENO}`, { activo: false })).status).toBe(404);
    expect((await como("admin").patch("/staff/no-es-uuid", { activo: false })).status).toBe(404);
    expect(bd.filas.find((f) => f.id === AJENO)?.activo).toBe(true);
  });

  it("13. body vacío o con email → 400", async () => {
    expect((await como("admin").patch(`/staff/${USUARIOS.recepcion.id}`, {})).status).toBe(400);
    const conEmail = await como("admin").patch(`/staff/${USUARIOS.recepcion.id}`, { email: "otro@gym.test" });
    expect(conEmail.status).toBe(400);
    expect(campos400(conEmail)).toContain("email");
  });
});

describe("seguridad", () => {
  it("14. los logs no contienen emails", async () => {
    montar(crearAuthAdminFalso({ ok: false, motivo: "fallo", detalle: "500 unexpected_failure" }));
    await como("admin").post("/staff", INVITACION);
    await como("dueno").post("/staff", { ...INVITACION, rol: "ADMIN" });
    const todo = JSON.stringify([...logger.error.mock.calls, ...logger.warn.mock.calls]);
    expect(todo).not.toMatch(/luisa|@/i);
  });
});
