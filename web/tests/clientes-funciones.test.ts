// Funciones puras de la lista de clientes (spec 0010): formato y filtros de la URL.
import { describe, expect, it } from "vitest";
import { aParamsUrl, aQueryApi, leerFiltros } from "../src/clientes/filtros";
import { contarClientes, detalleEstado, formatearTelefono, nombreCompleto } from "../src/clientes/formato";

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
