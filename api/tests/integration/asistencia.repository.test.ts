// Tests de integración del repositorio REAL de asistencias (spec 0023) contra Postgres.
// Cubren lo que el falso no puede: la foto del semáforo sacada de la vista, el UNIQUE(cliente_id, fecha)
// con dos clics a la vez, el filtro por gimnasio y la bitácora al borrar.
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { aDate, hoyEn, sumarDias } from "../../src/lib/fechas.js";
import { createAsistenciaRepository } from "../../src/repositories/asistencia.repository.js";
import { bitacoraDe, crearGimnasio, crearStaff, prisma } from "./db.js";

const repo = createAsistenciaRepository(prisma);
// La vista calcula "hoy" con now() de Postgres en la zona del gimnasio (por defecto, Ciudad de México).
const hoy = hoyEn("America/Mexico_City");
const dias = (n: number) => sumarDias(hoy, n);

let mio: { id: string };
let ajeno: { id: string };
let actorId: string;
let ana: { id: string; numero: number };
let luis: { id: string; numero: number };
let nuevo: { id: string; numero: number };
let bloqueadoId: string;
let ajenoId: string;

async function insertarCliente(gimnasioId: string, nombres: string, telefono: string, bloqueado = false) {
  return prisma.cliente.create({
    data: {
      gimnasioId,
      nombres,
      apellidos: "Prueba",
      telefono,
      estadoRegistro: bloqueado ? "BLOQUEADO" : "ACTIVO",
      bloqueadoEn: bloqueado ? new Date() : null,
    },
    select: { id: true, numero: true },
  });
}

/** Una membresía con su pago VALIDO (sin pago no cuenta para el semáforo). */
async function membresia(gimnasioId: string, clienteId: string, fechaFin: string) {
  const { id: planId } = await prisma.plan.create({
    data: { gimnasioId, nombre: `Mensual ${randomUUID().slice(0, 8)}`, precio: "500.00", duracionMeses: 1 },
  });
  const { id } = await prisma.membresia.create({
    data: { gimnasioId, clienteId, planId, fechaInicio: aDate(dias(-60)), fechaFin: aDate(fechaFin), precioAcordado: "500.00", creadaPorId: actorId },
  });
  await prisma.pago.create({ data: { gimnasioId, membresiaId: id, monto: "500.00", metodo: "EFECTIVO", registradoPorId: actorId } });
}

beforeEach(async () => {
  [mio, ajeno] = await Promise.all([crearGimnasio(), crearGimnasio()]);
  actorId = (await crearStaff(mio.id, { rol: "RECEPCION" })).id;
  ana = await insertarCliente(mio.id, "Ana", "5512345678");
  luis = await insertarCliente(mio.id, "Luis", "5587654321");
  nuevo = await insertarCliente(mio.id, "Nuevo", "5500000003");
  bloqueadoId = (await insertarCliente(mio.id, "Beto", "5500000004", true)).id;
  ajenoId = (await insertarCliente(ajeno.id, "Carla", "5599999999")).id;
  await membresia(mio.id, ana.id, dias(3)); // POR_VENCER (aviso por defecto: 7 días)
  await membresia(mio.id, luis.id, dias(-2)); // VENCIDO
});

const registrar = (clienteId: string, fecha = hoy) => repo.registrar(mio.id, clienteId, { fecha, actorId });

describe("registrar", () => {
  it("casos 7, 8 y 9: guarda la foto del semáforo de la vista y la membresía con la que entró", async () => {
    const porVencer = await registrar(ana.id);
    expect(porVencer).toEqual({
      tipo: "registrada",
      asistencia: {
        id: expect.any(String),
        fecha: hoy,
        registradaEn: expect.any(String),
        estadoAlEntrar: "POR_VENCER",
        cliente: { id: ana.id, numero: ana.numero, nombres: "Ana", apellidos: "Prueba" },
        membresia: { fechaFin: dias(3), diasRestantes: 3 },
      },
    });
    expect(await registrar(luis.id)).toMatchObject({ asistencia: { estadoAlEntrar: "VENCIDO", membresia: { diasRestantes: -2 } } });
    expect(await registrar(nuevo.id)).toMatchObject({ asistencia: { estadoAlEntrar: "SIN_MEMBRESIA", membresia: null } });

    const guardada = await prisma.asistencia.findFirstOrThrow({ where: { clienteId: ana.id } });
    expect(guardada).toMatchObject({ gimnasioId: mio.id, registradaPorId: actorId, estadoAlEntrar: "POR_VENCER", fecha: aDate(hoy) });
  });

  it("caso 10: la segunda del día → ya-registrada con la hora de la primera", async () => {
    const primera = await registrar(ana.id);
    if (primera.tipo !== "registrada") throw new Error("debía registrarse");
    expect(await registrar(ana.id)).toEqual({ tipo: "ya-registrada", registradaEn: primera.asistencia.registradaEn });
    // Otro día sí se puede
    expect((await registrar(ana.id, dias(-1))).tipo).toBe("registrada");
  });

  it("caso 11: dos registros a la vez del mismo cliente → uno entra, el otro ya-registrada; una sola fila", async () => {
    const resultados = await Promise.all([registrar(ana.id), registrar(ana.id), registrar(ana.id)]);
    expect(resultados.filter((r) => r.tipo === "registrada")).toHaveLength(1);
    expect(resultados.filter((r) => r.tipo === "ya-registrada")).toHaveLength(2);
    expect(await prisma.asistencia.count({ where: { clienteId: ana.id } })).toBe(1);
  });

  it("caso 13: cliente de otro gimnasio, bloqueado o inexistente → no-existe, sin guardar nada", async () => {
    for (const id of [ajenoId, bloqueadoId, randomUUID()]) {
      expect(await registrar(id)).toEqual({ tipo: "no-existe" });
    }
    expect(await prisma.asistencia.count({ where: { gimnasioId: mio.id } })).toBe(0);
  });

  it("la BD rechaza un estado que no sea del semáforo (CHECK)", async () => {
    await expect(
      prisma.asistencia.create({ data: { gimnasioId: mio.id, clienteId: ana.id, fecha: aDate(hoy), registradaPorId: actorId, estadoAlEntrar: "VIP" } }),
    ).rejects.toThrow();
  });
});

describe("listar", () => {
  it("caso 14 y 15: las de ese día y de SU gimnasio, la más reciente primero", async () => {
    await registrar(ana.id);
    await registrar(luis.id);
    await registrar(nuevo.id, dias(-1));
    await repo.registrar(ajeno.id, ajenoId, { fecha: hoy, actorId: (await crearStaff(ajeno.id)).id });

    const deHoy = await repo.listar(mio.id, hoy);
    expect(deHoy.map((a) => a.cliente.nombres)).toEqual(["Luis", "Ana"]);
    expect(deHoy[0]).toEqual({
      id: expect.any(String),
      fecha: hoy,
      registradaEn: expect.any(String),
      estadoAlEntrar: "VENCIDO",
      cliente: { id: luis.id, numero: luis.numero, nombres: "Luis", apellidos: "Prueba" },
    });
    expect((await repo.listar(mio.id, dias(-1))).map((a) => a.cliente.id)).toEqual([nuevo.id]);
  });
});

describe("borrar", () => {
  it("caso 16: quita la de hoy y deja BORRAR en la bitácora con los datos que tenía", async () => {
    const registro = await registrar(ana.id);
    if (registro.tipo !== "registrada") throw new Error("debía registrarse");
    const { id } = registro.asistencia;

    expect(await repo.borrar(mio.id, id, { hoy, actorId })).toEqual({ tipo: "borrada" });
    expect(await prisma.asistencia.count({ where: { id } })).toBe(0);

    const bitacora = await prisma.bitacoraAuditoria.findMany({ where: { gimnasioId: mio.id, entidad: "asistencias", entidadId: id } });
    expect(bitacora).toHaveLength(1);
    expect(bitacora[0]).toMatchObject({
      accion: "BORRAR",
      actorId,
      datosDespues: null,
      datosAntes: { clienteId: ana.id, fecha: hoy, registradaPorId: actorId, estadoAlEntrar: "POR_VENCER" },
    });
  });

  it("caso 17: una de otro día → no-es-de-hoy, y sigue ahí", async () => {
    const registro = await registrar(ana.id, dias(-1));
    if (registro.tipo !== "registrada") throw new Error("debía registrarse");
    expect(await repo.borrar(mio.id, registro.asistencia.id, { hoy, actorId })).toEqual({ tipo: "no-es-de-hoy" });
    expect(await prisma.asistencia.count({ where: { id: registro.asistencia.id } })).toBe(1);
  });

  it("caso 18: de otro gimnasio o inexistente → no-existe", async () => {
    const otroActor = (await crearStaff(ajeno.id)).id;
    const ajena = await repo.registrar(ajeno.id, ajenoId, { fecha: hoy, actorId: otroActor });
    if (ajena.tipo !== "registrada") throw new Error("debía registrarse");
    expect(await repo.borrar(mio.id, ajena.asistencia.id, { hoy, actorId })).toEqual({ tipo: "no-existe" });
    expect(await repo.borrar(mio.id, randomUUID(), { hoy, actorId })).toEqual({ tipo: "no-existe" });
    expect(await bitacoraDe(mio.id, ajena.asistencia.id, "clientes")).toHaveLength(0);
  });
});
