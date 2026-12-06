// Tests de la lógica sin React de la spec 0024 (docs/specs/0024-web-entradas.md): caso 21 y formatos.
import { describe, expect, it } from "vitest";
import { ApiError } from "../src/api/api-client";
import { describirEntrada, resultadoDeError } from "../src/asistencias/entrada";
import type { AsistenciaRegistrada } from "../src/asistencias/tipos";
import { formatearDiaMes, formatearHora, formatearNumero } from "../src/clientes/formato";
import type { Estado } from "../src/clientes/tipos";

const n = (s: string) => s.replace(/\s/g, " ");
const ANA = { id: "c1", numero: 42, nombres: "Ana", apellidos: "López García" };

const registrada = (estadoAlEntrar: Estado, membresia: AsistenciaRegistrada["membresia"]) =>
  describirEntrada({
    tipo: "registrada",
    asistencia: { id: "a1", fecha: "2026-12-06", registradaEn: "2026-12-06T13:15:00.000Z", estadoAlEntrar, cliente: ANA, membresia },
  });

describe("describirEntrada (caso 21)", () => {
  it("activo: verde, con la fecha y los días, sin cobrar", () => {
    expect(registrada("ACTIVO", { fechaFin: "2026-12-30", diasRestantes: 24 })).toEqual({
      tono: "activo",
      titulo: "Ana López García #42",
      detalle: "Activo: vence el 30 dic (en 24 días)",
      cobrarA: null,
    });
  });

  it("por vencer: singular, plural y «vence hoy»", () => {
    expect(registrada("POR_VENCER", { fechaFin: "2026-12-10", diasRestantes: 4 }).detalle).toBe("Por vencer: vence el 10 dic (en 4 días)");
    expect(registrada("POR_VENCER", { fechaFin: "2026-12-07", diasRestantes: 1 }).detalle).toBe("Por vencer: vence el 7 dic (en 1 día)");
    expect(registrada("POR_VENCER", { fechaFin: "2026-12-06", diasRestantes: 0 })).toMatchObject({ tono: "porVencer", detalle: "Por vencer: vence hoy" });
  });

  it("vencido: rojo, «hace N días» y Cobrar ahora", () => {
    expect(registrada("VENCIDO", { fechaFin: "2026-12-03", diasRestantes: -3 })).toEqual({
      tono: "vencido",
      titulo: "Ana López García #42",
      detalle: "Vencido: venció el 3 dic (hace 3 días)",
      cobrarA: "c1",
    });
    expect(registrada("VENCIDO", { fechaFin: "2026-12-05", diasRestantes: -1 }).detalle).toBe("Vencido: venció el 5 dic (hace 1 día)");
  });

  it("sin membresía: gris y Cobrar ahora", () => {
    expect(registrada("SIN_MEMBRESIA", null)).toMatchObject({ tono: "sinMembresia", detalle: "Sin membresía: todavía no ha pagado", cobrarA: "c1" });
  });

  it("ya registrada: la hora de la primera entrada", () => {
    const { tono, titulo } = describirEntrada({ tipo: "ya-registrada", cliente: ANA, registradaEn: "2026-12-06T13:15:00.000Z" });
    expect(tono).toBe("neutro");
    expect(n(titulo)).toBe("Ana López García ya registró su entrada hoy a las 7:15 a.m.");
  });

  it("no disponible y error de red", () => {
    expect(describirEntrada({ tipo: "no-disponible" })).toMatchObject({ tono: "error", titulo: expect.stringContaining("ya no está disponible") });
    expect(describirEntrada({ tipo: "error" })).toMatchObject({ tono: "error", titulo: expect.stringContaining("No pudimos registrar la entrada") });
  });
});

describe("resultadoDeError", () => {
  it("409 YA_REGISTRADA con su hora; 404; y lo demás es error", () => {
    const yaRegistrada = new ApiError(409, { error: "Conflict", mensaje: "…", codigo: "YA_REGISTRADA", registradaEn: "2026-12-06T13:15:00.000Z" });
    expect(resultadoDeError(yaRegistrada, ANA)).toEqual({ tipo: "ya-registrada", cliente: ANA, registradaEn: "2026-12-06T13:15:00.000Z" });
    expect(resultadoDeError(new ApiError(404, null), ANA)).toEqual({ tipo: "no-disponible" });
    expect(resultadoDeError(new ApiError(409, { codigo: "OTRO" }), ANA)).toEqual({ tipo: "error" });
    expect(resultadoDeError(new TypeError("Failed to fetch"), ANA)).toEqual({ tipo: "error" });
  });
});

describe("formatos de la spec 0024", () => {
  it("día y mes sin desfase, hora local y número con #", () => {
    expect(formatearDiaMes("2026-12-09")).toBe("9 dic");
    expect(formatearDiaMes("2027-01-01")).toBe("1 ene");
    // 05:30 UTC del 7 = 11:30 p. m. del 6 en Ciudad de México
    expect(n(formatearHora("2026-12-07T05:30:00.000Z"))).toBe("11:30 p.m.");
    expect(formatearNumero(42)).toBe("#42");
  });
});
