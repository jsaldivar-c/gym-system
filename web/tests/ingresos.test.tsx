// Tests de la spec 0013 (docs/specs/0013-web-ingresos.md): reporte de ingresos.
// Los tests corren con TZ=America/Mexico_City (vite.config.ts).
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReporteIngresos } from "../src/clientes/tipos";
import { atajoDe, esFecha, hoyLocal, leerPeriodo, periodoDe, porcentaje, sumarDias } from "../src/ingresos/periodo";
import { crearAuthFalso, crearFetchApi, montar, perfil, type Respuesta } from "./helpers";

const reporte = (extra: Partial<ReporteIngresos> = {}): ReporteIngresos => ({
  desde: "2026-11-01",
  hasta: "2026-11-29",
  total: "15500.00",
  pagos: 31,
  porMetodo: [
    { metodo: "EFECTIVO", total: "9000.00", pagos: 18 },
    { metodo: "TARJETA", total: "5000.00", pagos: 10 },
    { metodo: "TRANSFERENCIA", total: "1500.00", pagos: 3 },
  ],
  porDia: [
    { fecha: "2026-11-02", total: "1000.00", pagos: 2 },
    { fecha: "2026-11-28", total: "14500.00", pagos: 29 },
  ],
  anulados: { total: "0.00", pagos: 0 },
  ...extra,
});

const VACIO = reporte({
  total: "0.00",
  pagos: 0,
  porMetodo: [
    { metodo: "EFECTIVO", total: "0.00", pagos: 0 },
    { metodo: "TARJETA", total: "0.00", pagos: 0 },
    { metodo: "TRANSFERENCIA", total: "0.00", pagos: 0 },
  ],
  porDia: [],
});

/** Monta /ingresos como DUENO. `responder` recibe la query de cada GET /reportes/ingresos. */
function abrir(ruta = "/ingresos", responder: (q: URLSearchParams) => Respuesta = () => ({ status: 200, cuerpo: reporte() })) {
  const fetch = crearFetchApi((url) => (url.pathname === "/reportes/ingresos" ? responder(url.searchParams) : { status: 404 }), perfil("DUENO"));
  const montaje = montar({ ruta, auth: crearAuthFalso({ sesion: true }), fetch });
  /** La query de cada petición al reporte, como texto: "" o "desde=…&hasta=…". */
  const consultas = () =>
    fetch.mock.calls.map(([u]) => new URL(String(u))).filter((u) => u.pathname === "/reportes/ingresos").map((u) => u.searchParams.toString());
  return { ...montaje, consultas };
}

const ruta = () => screen.getByTestId("ruta").textContent;
const u = () => userEvent.setup();

// "Hoy" fijo: 29 nov 2026 a las 9 p. m. en Ciudad de México (en UTC ya es el 30).
// Solo se finge Date: los temporizadores reales siguen funcionando para userEvent y TanStack Query.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-30T03:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("reporte de ingresos", () => {
  it("1. sin parámetros: pide el reporte tal cual y muestra periodo, total y pagos", async () => {
    const { consultas } = abrir();

    const total = await screen.findByRole("region", { name: "Total" });
    expect(total).toHaveTextContent("$15,500.00");
    expect(total).toHaveTextContent("31 pagos");
    expect(screen.getByText("1 nov 2026 – 29 nov 2026")).toBeInTheDocument();
    expect(consultas()).toEqual([""]);
    expect(screen.getByRole("link", { name: "Este mes" })).toHaveAttribute("aria-current", "true");
  });

  it("2. por método: los tres con total, pagos y porcentaje", async () => {
    abrir();
    const metodos = within(await screen.findByRole("region", { name: "Por método" })).getAllByRole("listitem");
    expect(metodos.map((m) => m.textContent)).toEqual([
      "Efectivo$9,000.0018 pagos · 58 %",
      "Tarjeta$5,000.0010 pagos · 32 %",
      "Transferencia$1,500.003 pagos · 10 %",
    ]);
  });

  it("3. por día: del más reciente al más viejo", async () => {
    abrir();
    const filas = within(await screen.findByRole("table")).getAllByRole("row").slice(1);
    expect(filas.map((f) => f.textContent)).toEqual(["28 nov 202629$14,500.00", "2 nov 20262$1,000.00"]);
  });

  it("4. anulados: el aviso solo aparece si hubo", async () => {
    abrir(undefined, () => ({ status: 200, cuerpo: reporte({ anulados: { total: "500.00", pagos: 1 } }) }));
    expect(await screen.findByText(/Anulados en el periodo/)).toHaveTextContent(
      "Anulados en el periodo: $500.00 (1 pago). No se suman al total.",
    );
  });

  it("4b. sin anulados, no hay aviso", async () => {
    abrir();
    await screen.findByRole("region", { name: "Total" });
    expect(screen.queryByText(/Anulados/)).not.toBeInTheDocument();
  });

  it("5. sin cobros: $0.00, mensaje y sin porcentajes", async () => {
    abrir(undefined, () => ({ status: 200, cuerpo: VACIO }));
    expect(await screen.findByText("No hubo cobros en este periodo.")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Total" })).toHaveTextContent("$0.00");
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("6. «Mes pasado» → la URL y la petición llevan octubre completo", async () => {
    const { consultas } = abrir();
    await u().click(await screen.findByRole("link", { name: "Mes pasado" }));

    expect(ruta()).toBe("/ingresos?desde=2026-10-01&hasta=2026-10-31");
    await waitFor(() => expect(consultas()).toContain("desde=2026-10-01&hasta=2026-10-31"));
    expect(screen.getByRole("link", { name: "Mes pasado" })).toHaveAttribute("aria-current", "true");
  });

  it("7. Desde/Hasta + Ver → la URL y la petición llevan esas fechas", async () => {
    const { consultas } = abrir();
    const usuario = u();
    await usuario.type(await screen.findByLabelText("Desde"), "2026-11-10");
    await usuario.type(screen.getByLabelText("Hasta"), "2026-11-20");
    await usuario.click(screen.getByRole("button", { name: "Ver" }));

    expect(ruta()).toBe("/ingresos?desde=2026-11-10&hasta=2026-11-20");
    await waitFor(() => expect(consultas()).toContain("desde=2026-11-10&hasta=2026-11-20"));
  });

  it("8. 400 en hasta → el mensaje junto a las fechas", async () => {
    abrir("/ingresos?desde=2026-11-20&hasta=2026-11-10", () => ({
      status: 400,
      cuerpo: { error: "Bad Request", detalles: [{ campo: "hasta", mensaje: "Debe ser igual o posterior a desde" }] },
    }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Debe ser igual o posterior a desde");
    expect(screen.getByLabelText("Hasta")).toHaveValue("2026-11-10");
  });

  it("9. error de red → mensaje y Reintentar vuelve a pedir", async () => {
    let falla = true;
    const { consultas } = abrir(undefined, () => (falla ? "red" : { status: 200, cuerpo: reporte() }));

    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos cargar los ingresos.");
    falla = false;
    await u().click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("region", { name: "Total" })).toHaveTextContent("$15,500.00");
    expect(consultas()).toHaveLength(2);
  });

  it("10. fechas inválidas en la URL → se ignoran", async () => {
    const { consultas } = abrir("/ingresos?desde=abc&hasta=2026-02-30");
    await screen.findByRole("region", { name: "Total" });
    expect(consultas()).toEqual([""]);
  });
});

describe("periodo (funciones puras)", () => {
  it("11. hoyLocal usa la fecha del dispositivo, no la de UTC", () => {
    // 9 p. m. del 29 en Ciudad de México = 3 a. m. del 30 en UTC
    expect(hoyLocal(new Date("2026-11-30T03:00:00Z"))).toBe("2026-11-29");
  });

  it("12. atajos: hoy, 7 días y mes pasado (también de enero a diciembre)", () => {
    expect(periodoDe("HOY", "2026-11-29")).toEqual({ desde: "2026-11-29", hasta: "2026-11-29" });
    expect(periodoDe("SIETE_DIAS", "2026-11-03")).toEqual({ desde: "2026-10-28", hasta: "2026-11-03" });
    expect(periodoDe("MES_PASADO", "2026-11-29")).toEqual({ desde: "2026-10-01", hasta: "2026-10-31" });
    expect(periodoDe("MES_PASADO", "2027-01-15")).toEqual({ desde: "2026-12-01", hasta: "2026-12-31" });
    expect(periodoDe("MES_PASADO", "2028-03-01")).toEqual({ desde: "2028-02-01", hasta: "2028-02-29" }); // bisiesto
    expect(periodoDe("ESTE_MES", "2026-11-29")).toEqual({ desde: null, hasta: null });
  });

  it("12b. atajoDe reconoce el atajo, o null si es a la medida", () => {
    expect(atajoDe({ desde: null, hasta: null }, "2026-11-29")).toBe("ESTE_MES");
    expect(atajoDe({ desde: "2026-11-29", hasta: "2026-11-29" }, "2026-11-29")).toBe("HOY");
    expect(atajoDe({ desde: "2026-11-10", hasta: "2026-11-20" }, "2026-11-29")).toBeNull();
  });

  it("12c. esFecha, leerPeriodo, sumarDias y porcentaje", () => {
    expect(esFecha("2026-02-28")).toBe(true);
    expect(esFecha("2026-02-30")).toBe(false);
    expect(esFecha("abc")).toBe(false);
    expect(leerPeriodo(new URLSearchParams("desde=2026-11-01&hasta=nope"))).toEqual({ desde: "2026-11-01", hasta: null });
    expect(sumarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(porcentaje("0.10", "0.30")).toBe(33);
    expect(porcentaje("5.00", "0.00")).toBeNull();
  });
});
