// Funciones puras de la lista de clientes (spec 0010): formato y filtros de la URL.
import { describe, expect, it } from "vitest";
import { aParamsUrl, aQueryApi, leerFiltros } from "../src/clientes/filtros";
import {
  contarClientes,
  detalleEstado,
  enlaceWhatsApp,
  formatearDinero,
  formatearDuracion,
  formatearFecha,
  formatearFechaLarga,
  formatearInstante,
  formatearTelefono,
  mensajeWhatsApp,
  nombreCompleto,
  nombreNatural,
} from "../src/clientes/formato";

describe("formatearTelefono (caso 15)", () => {
  it.each([
    ["5512345678", "(55) 1234-5678"],
    ["123", "123"],
    ["55123456789", "55123456789"],
  ])("%s → %s", (entrada, salida) => expect(formatearTelefono(entrada)).toBe(salida));
});

describe("detalleEstado (caso 2)", () => {
  it.each([
    ["ACTIVO", 20, "Vence en 20 días"],
    ["POR_VENCER", 3, "Vence en 3 días"],
    ["POR_VENCER", 1, "Vence mañana"],
    ["POR_VENCER", 0, "Vence hoy"],
    ["VENCIDO", -1, "Venció ayer"],
    ["VENCIDO", -5, "Venció hace 5 días"],
    ["SIN_MEMBRESIA", null, "Nunca ha pagado"],
  ] as const)("%s con %s → %s", (estado, diasRestantes, texto) => {
    expect(detalleEstado({ estado, diasRestantes })).toBe(texto);
  });
});

it("nombreCompleto: apellidos primero", () => {
  expect(nombreCompleto({ nombres: "Ana", apellidos: "López García" })).toBe("López García, Ana");
});

it("contarClientes: singular, plural y miles", () => {
  expect([0, 1, 2, 1250].map(contarClientes)).toEqual(["0 clientes", "1 cliente", "2 clientes", "1,250 clientes"]);
});

describe("filtros en la URL", () => {
  const leer = (query: string) => leerFiltros(new URLSearchParams(query));

  it("lee los tres valores", () => {
    expect(leer("buscar=%20lop%20&estado=VENCIDO&pagina=2")).toEqual({ buscar: "lop", estado: "VENCIDO", pagina: 2 });
  });

  it.each(["estado=vencido", "estado=OTRO", "pagina=0", "pagina=-1", "pagina=abc", "pagina=1.5", ""])(
    "ignora lo inválido: %s",
    (query) => {
      expect(leer(query)).toEqual({ buscar: "", estado: null, pagina: 1 });
    },
  );

  it("recorta la búsqueda a 100 caracteres (el límite de la API)", () => {
    expect(leer(`buscar=${"a".repeat(150)}`).buscar).toHaveLength(100);
  });

  it("la URL solo lleva lo que no es el valor por defecto", () => {
    expect(aParamsUrl({ buscar: "", estado: null, pagina: 1 }).toString()).toBe("");
    expect(aParamsUrl({ buscar: "ana", estado: "ACTIVO", pagina: 3 }).toString()).toBe("buscar=ana&estado=ACTIVO&pagina=3");
  });

  it("la query de la API siempre lleva pagina y porPagina", () => {
    expect(aQueryApi({ buscar: "", estado: null, pagina: 1 })).toBe("pagina=1&porPagina=20");
  });
});

describe("formato de la ficha (spec 0011, caso 18)", () => {
  // Intl usa espacios especiales (no separables) en algunas salidas: se normalizan para comparar.
  const n = (s: string) => s.replace(/\s/g, " ");

  it("dinero: texto de la API → pesos mexicanos", () => {
    expect(formatearDinero("500.00")).toBe("$500.00");
    expect(formatearDinero("12500.5")).toBe("$12,500.50");
  });

  it("fecha de calendario SIN desfase: el 26 es el 26 aunque en México sea UTC-6", () => {
    expect(n(formatearFecha("2026-11-26"))).toBe("26 nov 2026");
    expect(n(formatearFecha("2026-01-01"))).toBe("1 ene 2026");
    expect(n(formatearFechaLarga("2026-11-20"))).toBe("20 de noviembre");
  });

  it("instante del pago en la hora local (los tests fijan America/Mexico_City)", () => {
    expect(n(formatearInstante("2026-11-27T01:30:00.000Z"))).toBe("26 nov 2026, 7:30 p.m.");
  });

  it("duración", () => {
    expect([1, 3, 12].map(formatearDuracion)).toEqual(["1 mes", "3 meses", "12 meses"]);
  });

  it("nombre natural", () => {
    expect(nombreNatural({ nombres: "Ana", apellidos: "López García" })).toBe("Ana López García");
  });

  const estado = (e: "ACTIVO" | "POR_VENCER" | "VENCIDO" | "SIN_MEMBRESIA", fechaFin: string | null) => ({
    estado: e,
    diasRestantes: null,
    fechaFin,
    membresiaId: null,
  });

  it.each([
    ["VENCIDO", "2026-11-20", "Hola Ana, te escribimos de Gym Centro. Tu membresía venció el 20 de noviembre. ¿Quieres renovarla?"],
    ["POR_VENCER", "2026-11-29", "Hola Ana, te escribimos de Gym Centro. Tu membresía vence el 29 de noviembre. ¿Quieres renovarla?"],
    ["ACTIVO", "2026-12-25", "Hola Ana, te escribimos de Gym Centro."],
    ["SIN_MEMBRESIA", null, "Hola Ana, te escribimos de Gym Centro."],
  ] as const)("mensaje de WhatsApp con %s", (e, fechaFin, mensaje) => {
    expect(n(mensajeWhatsApp("Ana María", "Gym Centro", estado(e, fechaFin)))).toBe(mensaje);
  });

  it("enlace de WhatsApp: 52 + 10 dígitos y el texto codificado", () => {
    expect(enlaceWhatsApp("5512345678", "Hola Ana, ¿qué tal?")).toBe(
      "https://wa.me/525512345678?text=Hola%20Ana%2C%20%C2%BFqu%C3%A9%20tal%3F",
    );
  });
});
