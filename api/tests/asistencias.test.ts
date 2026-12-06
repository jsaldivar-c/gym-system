// Tests de la spec 0023 (docs/specs/0023-api-asistencias.md): número de cliente y asistencias (check-in).
// Usan repositorios falsos: las consultas reales se prueban en tests/integration/asistencia.repository.test.ts.
import request from "supertest";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { EstadoCliente } from "../src/repositories/membresia.repository.js";
import { crearAsistenciaRepositoryFalso, type FilaAsistencia } from "./fakes/asistencia-repository.fake.js";
import { crearClienteRepositoryFalso, type FilaCliente } from "./fakes/cliente-repository.fake.js";
import { crearAppDePrueba, crearClaves, firmarToken, GIMNASIO, OTRO_GIMNASIO, USUARIOS } from "./helpers.js";

// 05:30 UTC del 6 de diciembre = 23:30 del 5 de diciembre en CDMX: "hoy" es el 5 (caso 12).
const AHORA = new Date("2026-12-06T05:30:00Z");
const HOY = "2026-12-05";

const ID = {
  ana: "c0000000-0000-4000-8000-000000000001",
  luis: "c0000000-0000-4000-8000-000000000002",
  nuevo: "c0000000-0000-4000-8000-000000000003",
  bloqueado: "c0000000-0000-4000-8000-000000000004",
  ajeno: "c0000000-0000-4000-8000-000000000099",
};

function cliente(id: string, numero: number, nombres: string, apellidos: string, extra: Partial<FilaCliente> = {}): FilaCliente {
  return {
    id,
    numero,
    gimnasioId: GIMNASIO.id,
    estadoRegistro: "ACTIVO",
    nombres,
    apellidos,
    telefono: `55000000${String(numero).padStart(2, "0")}`,
    fechaInscripcion: "2026-01-10",
    email: null,
    fechaNacimiento: null,
    contactoEmergenciaNombre: null,
    contactoEmergenciaTelefono: null,
    contactoEmergenciaParentesco: null,
    notas: null,
    ...extra,
  };
}

const clientes = (): FilaCliente[] => [
  cliente(ID.ana, 1, "Ana", "López"),
  cliente(ID.luis, 2, "Luis", "Ruiz"),
  cliente(ID.nuevo, 3, "Nuevo", "Cliente"),
  cliente(ID.bloqueado, 4, "Beto", "Bloqueado", { estadoRegistro: "BLOQUEADO" }),
  cliente(ID.ajeno, 1, "Carla", "Ajena", { gimnasioId: OTRO_GIMNASIO.id }),
];

const estados: Record<string, EstadoCliente> = {
  [ID.ana]: { estado: "POR_VENCER", diasRestantes: 4, fechaFin: "2026-12-09", membresiaId: "m1" },
  [ID.luis]: { estado: "VENCIDO", diasRestantes: -3, fechaFin: "2026-12-02", membresiaId: "m2" },
  // ID.nuevo: sin membresía
};

/** Una entrada de AYER, para probar que no se puede borrar. */
const ayer = (): FilaAsistencia => ({
  id: "a5000000-0000-4000-8000-000000000001",
  gimnasioId: GIMNASIO.id,
  registradaPorId: USUARIOS.recepcion.id,
  fecha: "2026-12-04",
  registradaEn: "2026-12-04T14:00:00.000Z",
  estadoAlEntrar: "ACTIVO",
  cliente: { id: ID.ana, numero: 1, nombres: "Ana", apellidos: "López" },
});

/** Una entrada de hoy en OTRO gimnasio: nunca debe verse. */
const ajena = (): FilaAsistencia => ({
  id: "a5000000-0000-4000-8000-000000000099",
  gimnasioId: OTRO_GIMNASIO.id,
  registradaPorId: USUARIOS.recepcion.id,
  fecha: HOY,
  registradaEn: "2026-12-05T20:00:00.000Z",
  estadoAlEntrar: "ACTIVO",
  cliente: { id: ID.ajeno, numero: 1, nombres: "Carla", apellidos: "Ajena" },
});

let claves: Awaited<ReturnType<typeof crearClaves>>;
let token: string;
beforeAll(async () => {
  claves = await crearClaves();
  token = await firmarToken(claves, { sub: USUARIOS.recepcion.id });
});

let bd: ReturnType<typeof crearAsistenciaRepositoryFalso>;
let reloj: Date;
let prueba: ReturnType<typeof crearAppDePrueba>;
beforeEach(() => {
  reloj = AHORA;
  const filas = clientes();
  bd = crearAsistenciaRepositoryFalso(filas, estados, { inicial: [ayer(), ajena()], ahora: () => reloj });
  prueba = crearAppDePrueba({
    keys: claves.jwks,
    clienteRepository: crearClienteRepositoryFalso(filas, estados).repo,
    asistenciaRepository: bd.repo,
    ahora: () => reloj,
  });
});

const conToken = (req: request.Test) => req.set("Authorization", `Bearer ${token}`);
const api = {
  registrar: (clienteId: string) => conToken(request(prueba.app).post(`/clientes/${clienteId}/asistencias`)),
  listar: (query = "") => conToken(request(prueba.app).get(`/asistencias${query}`)),
  borrar: (id: string) => conToken(request(prueba.app).delete(`/asistencias/${id}`)),
};

describe("POST /clientes/:clienteId/asistencias", () => {
  it("caso 7 y 12: registra la entrada con la foto del semáforo; a las 23:30 de CDMX la fecha es ese día", async () => {
    const res = await api.registrar(ID.ana);
    expect(res.status).toBe(201);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body).toEqual({
      id: expect.any(String),
      fecha: HOY, // no "2026-12-06", que es la fecha en UTC
      registradaEn: AHORA.toISOString(),
      estadoAlEntrar: "POR_VENCER",
      cliente: { id: ID.ana, numero: 1, nombres: "Ana", apellidos: "López" },
      membresia: { fechaFin: "2026-12-09", diasRestantes: 4 },
    });
  });

  it("caso 8: un cliente vencido SÍ se registra (recepción decide), con días restantes negativos", async () => {
    const res = await api.registrar(ID.luis);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ estadoAlEntrar: "VENCIDO", membresia: { fechaFin: "2026-12-02", diasRestantes: -3 } });
  });

  it("caso 9: sin membresía → 201 con membresia: null", async () => {
    const res = await api.registrar(ID.nuevo);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ estadoAlEntrar: "SIN_MEMBRESIA", membresia: null });
  });

  it("caso 10: la segunda entrada del día → 409 YA_REGISTRADA con la hora de la primera, sin duplicar", async () => {
    await api.registrar(ID.ana);
    reloj = new Date(AHORA.getTime() + 10 * 60 * 1000); // diez minutos después
    const res = await api.registrar(ID.ana);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Conflict", mensaje: "Ya registró su entrada hoy", codigo: "YA_REGISTRADA", registradaEn: AHORA.toISOString() });
    expect(bd.filas.filter((f) => f.cliente.id === ID.ana && f.fecha === HOY)).toHaveLength(1);
  });

  it.each([
    ["de otro gimnasio", ID.ajeno],
    ["bloqueado", ID.bloqueado],
    ["que no existe", "c0000000-0000-4000-8000-0000000000ff"],
    ["que no es UUID", "no-es-uuid"],
  ])("caso 13: cliente %s → 404", async (_caso, id) => {
    const res = await api.registrar(id);
    expect(res.status).toBe(404);
  });
});

describe("GET /asistencias", () => {
  it("caso 14: las de hoy de SU gimnasio, la más reciente primero, con el total", async () => {
    await api.registrar(ID.ana);
    reloj = new Date(AHORA.getTime() + 60 * 1000);
    await api.registrar(ID.luis);

    const res = await api.listar();
    expect(res.status).toBe(200);
    expect(res.body.meta).toEqual({ fecha: HOY, total: 2 });
    expect(res.body.data.map((a: { cliente: { nombres: string } }) => a.cliente.nombres)).toEqual(["Luis", "Ana"]);
    expect(res.body.data[0]).toEqual({
      id: expect.any(String),
      fecha: HOY,
      registradaEn: reloj.toISOString(),
      estadoAlEntrar: "VENCIDO",
      cliente: { id: ID.luis, numero: 2, nombres: "Luis", apellidos: "Ruiz" },
    });
  });

  it("caso 15: ?fecha= trae las de ese día", async () => {
    const res = await api.listar("?fecha=2026-12-04");
    expect(res.status).toBe(200);
    expect(res.body.meta).toEqual({ fecha: "2026-12-04", total: 1 });
  });

  it.each(["2026-12-06", "2026-02-30", "ayer"])("caso 15: fecha futura o inválida (%s) → 400", async (fecha) => {
    const res = await api.listar(`?fecha=${fecha}`);
    expect(res.status).toBe(400);
    expect(res.body.detalles[0].campo).toBe("fecha");
  });
});

describe("DELETE /asistencias/:id", () => {
  it("caso 16: quita una de hoy → 204, queda en la bitácora y se puede volver a registrar", async () => {
    const { body } = await api.registrar(ID.ana);
    const res = await api.borrar(body.id);
    expect(res.status).toBe(204);
    expect(bd.bitacora).toEqual([
      { gimnasioId: GIMNASIO.id, actorId: USUARIOS.recepcion.id, accion: "BORRAR", entidad: "asistencias", entidadId: body.id },
    ]);
    expect((await api.registrar(ID.ana)).status).toBe(201);
  });

  it("caso 17: una de ayer → 409 NO_ES_DE_HOY (el historial no se reescribe)", async () => {
    const res = await api.borrar(ayer().id);
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ codigo: "NO_ES_DE_HOY" });
    expect(bd.filas.some((f) => f.id === ayer().id)).toBe(true);
  });

  it.each([
    ["de otro gimnasio", ajena().id],
    ["que no existe", "a5000000-0000-4000-8000-0000000000ff"],
    ["que no es UUID", "no-es-uuid"],
  ])("caso 18: %s → 404", async (_caso, id) => {
    expect((await api.borrar(id)).status).toBe(404);
  });
});

it.each([
  ["POST", (app: typeof prueba.app) => request(app).post(`/clientes/${ID.ana}/asistencias`)],
  ["GET", (app: typeof prueba.app) => request(app).get("/asistencias")],
  ["DELETE", (app: typeof prueba.app) => request(app).delete(`/asistencias/${ayer().id}`)],
])("caso 19: %s sin token → 401, sin caché", async (_metodo, peticion) => {
  const res = await peticion(prueba.app);
  expect(res.status).toBe(401);
  expect(res.headers["cache-control"]).toBe("no-store");
});

describe("número de cliente en /clientes", () => {
  const post = (body: object) => conToken(request(prueba.app).post("/clientes")).send(body);
  const patch = (id: string, body: object) => conToken(request(prueba.app).patch(`/clientes/${id}`)).send(body);

  it("caso 1: el cliente nuevo trae el siguiente número de su gimnasio", async () => {
    const res = await post({ nombres: "Marta", apellidos: "Díaz", telefono: "4421234567" });
    expect(res.status).toBe(201);
    expect(res.body.numero).toBe(5); // el gimnasio ya usó del 1 al 4 (el bloqueado también: no se reutilizan)
  });

  it("caso 3: el número no se elige ni se cambia → 400", async () => {
    const alta = await post({ nombres: "Marta", apellidos: "Díaz", telefono: "4421234567", numero: 77 });
    expect(alta.status).toBe(400);
    expect(alta.body.detalles).toEqual([{ campo: "numero", mensaje: "Campo no permitido" }]);
    const edicion = await patch(ID.ana, { numero: 77 });
    expect(edicion.status).toBe(400);
  });

  it("casos 5 y 6: ?buscar=2 trae al #2 primero; ?buscar=#2 solo al #2", async () => {
    const conNumero = await conToken(request(prueba.app).get("/clientes?buscar=2"));
    expect(conNumero.body.data[0]).toMatchObject({ id: ID.luis, numero: 2 });

    const soloNumero = await conToken(request(prueba.app).get("/clientes").query({ buscar: "#2" }));
    expect(soloNumero.body.data.map((c: { id: string }) => c.id)).toEqual([ID.luis]);
  });
});
