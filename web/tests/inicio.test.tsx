// Tests de la spec 0014 (docs/specs/0014-web-dashboard.md): el dashboard de Inicio.
// Los tests corren con TZ=America/Mexico_City (vite.config.ts).
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Estado, ReporteIngresos } from "../src/clientes/tipos";
import { contarEstado, contarTotal, fechaDeHoy } from "../src/inicio/resumen";
import type { Rol } from "../src/sesion/sesion-context";
import { crearAuthFalso, crearFetchApi, montar, perfil, type Respuesta } from "./helpers";

const NUMEROS: Record<Estado, number> = { VENCIDO: 12, POR_VENCER: 6, ACTIVO: 85, SIN_MEMBRESIA: 3 };

/** Una página de GET /clientes: para el conteo solo importa meta.total. */
const pagina = (total: number): Respuesta => ({ status: 200, cuerpo: { data: [], meta: { pagina: 1, porPagina: 1, total } } });

const REPORTE: Partial<ReporteIngresos> = { desde: "2026-11-01", hasta: "2026-11-29", total: "15500.00", pagos: 31 };

interface Opciones {
  rol?: Rol;
  conteo?: (estado: Estado) => Respuesta;
  ingresos?: () => Respuesta;
}

/** Monta / con sesión. Responde los conteos y el reporte según las opciones. */
function abrir({ rol = "RECEPCION", conteo = (e) => pagina(NUMEROS[e]), ingresos = () => ({ status: 200, cuerpo: REPORTE }) }: Opciones = {}) {
  const fetch = crearFetchApi((url) => {
    if (url.pathname === "/clientes") return conteo(url.searchParams.get("estado") as Estado);
    if (url.pathname === "/reportes/ingresos") return ingresos();
    return { status: 404 };
  }, perfil(rol));
  const montaje = montar({ auth: crearAuthFalso({ sesion: true }), fetch });
  const pedidas = (ruta: string) => fetch.mock.calls.map(([u]) => new URL(String(u))).filter((u) => u.pathname === ruta);
  return { ...montaje, pedidas };
}

const tarjetas = async () => {
  const seccion = await screen.findByRole("region", { name: "Clientes" });
  await waitFor(() => expect(seccion).toHaveAttribute("aria-busy", "false"));
  return within(seccion).getAllByRole("link").slice(0, 4);
};

describe("dashboard: clientes", () => {
  it("1. pide los cuatro conteos con porPagina=1 y muestra número, palabra y pista", async () => {
    const { pedidas } = abrir();
    const [vencidos] = await tarjetas();

    expect(vencidos).toHaveTextContent("Vencidos12Ya deben su membresía");
    const consultas = pedidas("/clientes").map((u) => u.search);
    expect(consultas).toEqual(
      expect.arrayContaining(["?estado=VENCIDO&porPagina=1", "?estado=POR_VENCER&porPagina=1", "?estado=ACTIVO&porPagina=1", "?estado=SIN_MEMBRESIA&porPagina=1"]),
    );
    expect(consultas).toHaveLength(4);
  });

  it("2 y 3. orden de las tarjetas, nombre accesible y enlace a la lista filtrada", async () => {
    abrir();
    const lista = await tarjetas();

    expect(lista.map((t) => t.getAttribute("aria-label"))).toEqual(["12 vencidos", "6 por vencer", "85 activos", "3 sin membresía"]);
    expect(lista.map((t) => t.getAttribute("href"))).toEqual([
      "/clientes?estado=VENCIDO",
      "/clientes?estado=POR_VENCER",
      "/clientes?estado=ACTIVO",
      "/clientes?estado=SIN_MEMBRESIA",
    ]);
    expect(screen.getByRole("link", { name: "12 vencidos" })).toHaveAccessibleDescription("Ya deben su membresía");
  });

  it("4. el total es la suma, con enlace a todos", async () => {
    abrir();
    expect(await screen.findByText(/106 clientes en total/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver todos" })).toHaveAttribute("href", "/clientes");
  });

  it("5. singular", async () => {
    abrir({ conteo: (e) => pagina(e === "VENCIDO" ? 1 : 0) });
    expect(await screen.findByRole("link", { name: "1 vencido" })).toBeInTheDocument();
    expect(await screen.findByText(/1 cliente en total/)).toBeInTheDocument();
  });

  it("6. sin clientes: todo en 0 e invita a registrar", async () => {
    abrir({ conteo: () => pagina(0) });
    expect(await screen.findByText(/Aún no hay clientes/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Registrar cliente" })).toHaveAttribute("href", "/clientes/nuevo");
    expect(screen.getByRole("link", { name: "0 vencidos" })).toBeInTheDocument();
  });

  it("7. un conteo falla → mensaje; Reintentar vuelve a pedir solo ese", async () => {
    let falla = true;
    const { pedidas } = abrir({ conteo: (e) => (e === "ACTIVO" && falla ? "red" : pagina(NUMEROS[e])) });

    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos cargar los números.");
    expect(screen.getByRole("link", { name: "12 vencidos" })).toBeInTheDocument();
    falla = false;
    await userEvent.setup().click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByRole("link", { name: "85 activos" })).toBeInTheDocument();
    const porEstado = (e: Estado) => pedidas("/clientes").filter((u) => u.searchParams.get("estado") === e).length;
    expect(porEstado("ACTIVO")).toBe(2);
    expect(porEstado("VENCIDO")).toBe(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("12. las llaves cuelgan de ['clientes']: un alta o un cobro las invalidan", async () => {
    const { queryClient, pedidas } = abrir();
    await tarjetas();
    expect(pedidas("/clientes")).toHaveLength(4);

    // Lo mismo que hacen el alta (spec 0012) y el cobro (spec 0011) al terminar.
    await queryClient.invalidateQueries({ queryKey: ["clientes"] });
    // La pantalla está a la vista: los cuatro conteos se vuelven a pedir solos.
    expect(pedidas("/clientes")).toHaveLength(8);
  });
});

describe("dashboard: ingresos del mes", () => {
  it("8. RECEPCION no ve ingresos ni los pide", async () => {
    const { pedidas } = abrir({ rol: "RECEPCION" });
    await tarjetas();
    expect(screen.queryByRole("region", { name: "Ingresos del mes" })).not.toBeInTheDocument();
    expect(pedidas("/reportes/ingresos")).toHaveLength(0);
  });

  it.each(["DUENO", "ADMIN"] as const)("9. %s ve el total y los pagos del mes, con enlace a Ingresos", async (rol) => {
    const { pedidas } = abrir({ rol });
    const region = await screen.findByRole("region", { name: "Ingresos del mes" });

    expect(await within(region).findByText("$15,500.00")).toBeInTheDocument();
    expect(region).toHaveTextContent("31 pagos este mes");
    expect(within(region).getByRole("link", { name: "Ver ingresos" })).toHaveAttribute("href", "/ingresos");
    expect(pedidas("/reportes/ingresos").map((u) => u.search)).toEqual([""]);
  });

  it("10. los ingresos fallan → su mensaje; las tarjetas siguen", async () => {
    abrir({ rol: "DUENO", ingresos: () => ({ status: 500 }) });
    const region = await screen.findByRole("region", { name: "Ingresos del mes" });

    expect(await within(region).findByRole("alert")).toHaveTextContent("No pudimos cargar los ingresos.");
    expect(within(region).getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "12 vencidos" })).toBeInTheDocument();
  });

  it("11. comparte la caché con la pantalla de Ingresos («Este mes»)", async () => {
    const { queryClient } = abrir({ rol: "DUENO" });
    await screen.findByText("$15,500.00");
    expect(queryClient.getQueryData(["ingresos", { desde: null, hasta: null }])).toMatchObject({ total: "15500.00" });
  });
});

describe("resumen (funciones puras)", () => {
  it("13. fechaDeHoy usa la fecha local del dispositivo, en español", () => {
    // 9 p. m. del domingo 29 en Ciudad de México = 3 a. m. del lunes 30 en UTC
    expect(fechaDeHoy(new Date("2026-11-30T03:00:00Z"))).toBe("domingo, 29 de noviembre");
  });

  it("contarEstado y contarTotal: singular, plural y miles", () => {
    expect(contarEstado(1, "VENCIDO")).toBe("1 vencido");
    expect(contarEstado(6, "POR_VENCER")).toBe("6 por vencer");
    expect(contarEstado(1250, "ACTIVO")).toBe("1,250 activos");
    expect(contarEstado(1, "SIN_MEMBRESIA")).toBe("1 sin membresía");
    expect(contarTotal(1)).toBe("1 cliente en total");
    expect(contarTotal(0)).toBe("0 clientes en total");
  });
});
