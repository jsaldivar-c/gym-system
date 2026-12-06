// Tests de la spec 0024 (docs/specs/0024-web-entradas.md). Cada `it` es un caso de la tabla.
// La API falsa guarda las entradas en memoria: registrar agrega una y quitar la borra, como la real.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Asistencia, AsistenciaRegistrada } from "../src/asistencias/tipos";
import type { ClienteConEstado, EstadoCliente } from "../src/clientes/tipos";
import { crearAuthFalso, crearFetchApi, montar, perfil, type Respuesta } from "./helpers";
import type { Rol } from "../src/sesion/sesion-context";

const n = (s: string | null) => (s ?? "").replace(/\s/g, " ");

function cliente(numero: number, nombres: string, apellidos: string, estado: Partial<EstadoCliente>): ClienteConEstado {
  return {
    id: `7c1e0000-0000-4000-8000-${String(numero).padStart(12, "0")}`,
    numero,
    nombres,
    apellidos,
    telefono: "5512345678",
    email: null,
    fechaNacimiento: null,
    fechaInscripcion: "2026-01-10",
    contactoEmergencia: null,
    notas: null,
    estado: { estado: "ACTIVO", diasRestantes: 24, fechaFin: "2026-12-30", membresiaId: "m", ...estado },
  };
}

const ANA = cliente(42, "Ana", "López García", { estado: "ACTIVO", diasRestantes: 24, fechaFin: "2026-12-30" });
const ANABEL = cliente(7, "Anabel", "Ruiz", { estado: "POR_VENCER", diasRestantes: 4, fechaFin: "2026-12-10" });
const LUIS = cliente(3, "Luis", "Pérez", { estado: "VENCIDO", diasRestantes: -3, fechaFin: "2026-12-03" });
const SOFI = cliente(9, "Sofía", "Mora", { estado: "SIN_MEMBRESIA", diasRestantes: null, fechaFin: null, membresiaId: null });
const TODOS = [ANA, ANABEL, LUIS, SOFI];

const HORA = "2026-12-06T13:15:00.000Z"; // 7:15 a. m. en Ciudad de México

const entrada = (c: ClienteConEstado, id = `a-${c.numero}`, registradaEn = HORA): Asistencia => ({
  id,
  fecha: "2026-12-06",
  registradaEn,
  estadoAlEntrar: c.estado.estado,
  cliente: { id: c.id, numero: c.numero, nombres: c.nombres, apellidos: c.apellidos },
});

interface Opciones {
  inicial?: Asistencia[];
  /** Responde distinto al POST de un cliente (por ejemplo, 409 o red). Si devuelve undefined, registra normal. */
  alRegistrar?: (c: ClienteConEstado) => Respuesta | undefined | Promise<Respuesta | undefined>;
  alQuitar?: (id: string) => Respuesta | undefined;
  alBuscar?: () => Respuesta | undefined;
  rol?: Rol;
  ruta?: string;
}

async function abrir({ inicial = [], alRegistrar, alQuitar, alBuscar, rol, ruta = "/entradas" }: Opciones = {}) {
  const entradas = [...inicial];
  const fetch = crearFetchApi(async (url, init) => {
    const metodo = init?.method ?? "GET";
    if (url.pathname === "/clientes" && metodo === "GET") {
      const especial = alBuscar?.();
      if (especial) return especial;
      const buscar = (url.searchParams.get("buscar") ?? "").toLowerCase();
      const numero = /^#?(\d+)$/.exec(buscar)?.[1];
      const data = numero ? TODOS.filter((c) => c.numero === Number(numero)) : TODOS.filter((c) => c.nombres.toLowerCase().includes(buscar));
      return { status: 200, cuerpo: { data, meta: { pagina: 1, porPagina: 5, total: data.length } } };
    }
    const registro = /^\/clientes\/([^/]+)\/asistencias$/.exec(url.pathname);
    if (registro && metodo === "POST") {
      const c = TODOS.find((x) => x.id === registro[1])!;
      const especial = await alRegistrar?.(c);
      if (especial) return especial;
      const nueva = entrada(c, `a-${c.numero}`, new Date().toISOString());
      entradas.unshift(nueva);
      const { estado, fechaFin, diasRestantes } = c.estado;
      const cuerpo: AsistenciaRegistrada = {
        ...nueva,
        membresia: estado === "SIN_MEMBRESIA" ? null : { fechaFin: fechaFin!, diasRestantes: diasRestantes! },
      };
      return { status: 201, cuerpo };
    }
    if (url.pathname === "/asistencias" && metodo === "GET") {
      return { status: 200, cuerpo: { data: entradas, meta: { fecha: "2026-12-06", total: entradas.length } } };
    }
    const quitar = /^\/asistencias\/([^/]+)$/.exec(url.pathname);
    if (quitar && metodo === "DELETE") {
      const especial = alQuitar?.(quitar[1]!);
      if (especial) return especial;
      entradas.splice(
        entradas.findIndex((e) => e.id === quitar[1]),
        1,
      );
      return { status: 204 };
    }
    return { status: 404 };
  }, perfil(rol));

  const montaje = montar({ ruta, auth: crearAuthFalso({ sesion: true }), fetch });
  const llamadas = (metodo: string, patron: RegExp) =>
    fetch.mock.calls.filter(([u, init]) => (init?.method ?? "GET") === metodo && patron.test(new URL(String(u)).pathname));
  const busquedas = () =>
    fetch.mock.calls.map(([u]) => new URL(String(u))).filter((u) => u.pathname === "/clientes").map((u) => u.searchParams.toString());
  // Primero carga la sesión (/me); la pantalla aparece después.
  if (ruta === "/entradas") await screen.findByRole("searchbox", { name: "Nombre o número del cliente" });
  return { ...montaje, entradas, llamadas, busquedas };
}

const buscador = () => screen.getByRole("searchbox", { name: "Nombre o número del cliente" });
const resultados = async () => within(await screen.findByRole("region", { name: "Resultados de la búsqueda" }));
const listaHoy = () => within(screen.getByRole("region", { name: /Entradas de hoy/ }));
const tarjeta = () => screen.getAllByRole("status").find((s) => s.textContent !== "")!;
const POST = /\/asistencias$/;

describe("pantalla de entradas", () => {
  it("1. el buscador tiene el foco y se ve la lista de hoy con su total", async () => {
    await abrir({ inicial: [entrada(LUIS, "a1", "2026-12-06T13:32:00.000Z"), entrada(ANA, "a2")] });

    await screen.findByRole("heading", { name: "Entradas de hoy · 2" });
    expect(buscador()).toHaveFocus();
    expect(screen.getByText("2 hoy")).toBeInTheDocument();
  });

  it("2. «Entradas» aparece después de Inicio para los tres roles", async () => {
    for (const rol of ["RECEPCION", "ADMIN", "DUENO"] as const) {
      const { unmount } = await abrir({ rol });
      const nav = within(await screen.findByRole("navigation", { name: "Secciones" }));
      const nombres = nav.getAllByRole("link").map((a) => a.textContent);
      expect(nombres.slice(0, 2)).toEqual(["Inicio", "Entradas"]);
      unmount();
    }
  });

  it("3. buscar muestra hasta 5 resultados con nombre, número, badge y botón", async () => {
    const { busquedas } = await abrir();
    await userEvent.setup().type(buscador(), "ana");

    expect(await (await resultados()).findByText("Ana López García")).toBeInTheDocument();
    expect(busquedas().at(-1)).toBe("buscar=ana&porPagina=5");
    expect(busquedas().filter((b) => b.includes("buscar"))).toHaveLength(1); // espera a que termine de escribir
    const fila = (await resultados()).getByText("Ana López García").closest("li")!;
    expect(within(fila).getByText("#42")).toBeInTheDocument();
    expect(within(fila).getByText("Activo")).toBeInTheDocument();
    expect(within(fila).getByRole("button", { name: "Registrar entrada de Ana López García" })).toBeInTheDocument();
  });

  it("4. Registrar entrada: POST, tarjeta verde, buscador vacío y con foco", async () => {
    const { llamadas } = await abrir();
    const u = userEvent.setup();
    await u.type(buscador(), "ana");
    await u.click(await (await resultados()).findByRole("button", { name: "Registrar entrada de Ana López García" }));

    await waitFor(() => expect(n(tarjeta().textContent)).toContain("Ana López García #42Activo: vence el 30 dic (en 24 días)"));
    expect(tarjeta().querySelector("[data-tono]")).toHaveAttribute("data-tono", "activo");
    expect(llamadas("POST", POST)).toHaveLength(1);
    expect(String(llamadas("POST", POST)[0]![0])).toContain(`/clientes/${ANA.id}/asistencias`);
    expect(buscador()).toHaveValue("");
    expect(buscador()).toHaveFocus();
  });

  it("5 y 6. escribir 42 y Enter (sin esperar la búsqueda) registra al primero", async () => {
    const { llamadas } = await abrir();
    await userEvent.setup().type(buscador(), "42{Enter}");

    await waitFor(() => expect(llamadas("POST", POST)).toHaveLength(1));
    expect(String(llamadas("POST", POST)[0]![0])).toContain(ANA.id);
    await waitFor(() => expect(n(tarjeta().textContent)).toContain("Ana López García #42"));
  });

  it("7. por vencer: ámbar con los días", async () => {
    await abrir();
    await userEvent.setup().type(buscador(), "#7{Enter}");
    await waitFor(() => expect(n(tarjeta().textContent)).toContain("Por vencer: vence el 10 dic (en 4 días)"));
    expect(tarjeta().querySelector("[data-tono]")).toHaveAttribute("data-tono", "porVencer");
  });

  it("8. vencido: rojo, «hace N días» y Cobrar ahora lleva al cobro", async () => {
    await abrir();
    const u = userEvent.setup();
    await u.type(buscador(), "3{Enter}");

    await waitFor(() => expect(n(tarjeta().textContent)).toContain("Vencido: venció el 3 dic (hace 3 días)"));
    expect(tarjeta().querySelector("[data-tono]")).toHaveAttribute("data-tono", "vencido");
    await u.click(screen.getByRole("link", { name: "Cobrar ahora" }));
    expect(screen.getByTestId("ruta").textContent).toBe(`/clientes/${LUIS.id}/cobrar`);
  });

  it("9. sin membresía: Cobrar ahora", async () => {
    await abrir();
    await userEvent.setup().type(buscador(), "9{Enter}");
    await waitFor(() => expect(n(tarjeta().textContent)).toContain("Sin membresía: todavía no ha pagado"));
    expect(screen.getByRole("link", { name: "Cobrar ahora" })).toHaveAttribute("href", `/clientes/${SOFI.id}/cobrar`);
  });

  it("10. 409 YA_REGISTRADA: avisa con la hora y no duplica", async () => {
    await abrir({
      inicial: [entrada(ANA)],
      alRegistrar: () => ({
        status: 409,
        cuerpo: { error: "Conflict", mensaje: "Ya registró su entrada hoy", codigo: "YA_REGISTRADA", registradaEn: HORA },
      }),
    });
    await screen.findByRole("heading", { name: "Entradas de hoy · 1" });
    await userEvent.setup().type(buscador(), "42{Enter}");

    await waitFor(() => expect(n(tarjeta().textContent)).toBe("Ana López García ya registró su entrada hoy a las 7:15 a.m."));
    expect(screen.getByRole("heading", { name: "Entradas de hoy · 1" })).toBeInTheDocument();
  });

  it("11. doble clic y doble Enter: un solo POST", async () => {
    let soltar = () => {};
    const espera = new Promise<void>((r) => (soltar = r));
    const { llamadas } = await abrir({ alRegistrar: () => espera.then(() => undefined) });
    const u = userEvent.setup();

    await u.type(buscador(), "42{Enter}{Enter}");
    await waitFor(() => expect(llamadas("POST", POST)).toHaveLength(1));
    // Mientras sigue en camino, los botones están deshabilitados
    const boton = await (await resultados()).findByRole("button", { name: /de Ana López García/ });
    expect(boton).toBeDisabled();
    expect(boton).toHaveTextContent("Registrando…");
    await u.dblClick(boton);
    soltar();

    await waitFor(() => expect(n(tarjeta().textContent)).toContain("Ana López García #42"));
    expect(llamadas("POST", POST)).toHaveLength(1);
  });

  it("12. error de red al registrar: mensaje y conserva lo escrito", async () => {
    await abrir({ alRegistrar: () => "red" });
    await userEvent.setup().type(buscador(), "42{Enter}");

    await waitFor(() => expect(tarjeta()).toHaveTextContent("No pudimos registrar la entrada. Revisa tu conexión e inténtalo de nuevo."));
    expect(buscador()).toHaveValue("42");
  });

  it("13. sin resultados: mensaje y enlace a Nuevo cliente", async () => {
    await abrir();
    await userEvent.setup().type(buscador(), "zzz");

    expect(await screen.findByText(/No encontramos a nadie con «zzz»/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Nuevo cliente" })).toHaveAttribute("href", "/clientes/nuevo");
  });

  it("14. lista de hoy: hora, nombre con enlace, número y el estado CON QUE ENTRÓ", async () => {
    await abrir({ inicial: [entrada(LUIS, "a1", "2026-12-06T13:32:00.000Z"), entrada(ANA, "a2")] });
    const filas = await listaHoy().findAllByRole("listitem");

    expect(filas.map((f) => n(f.textContent))).toEqual([
      "7:32 a.m.Luis Pérez#3VencidoQuitar la entrada de Luis Pérez",
      "7:15 a.m.Ana López García#42ActivoQuitar la entrada de Ana López García",
    ]);
    expect(within(filas[0]!).getByRole("link", { name: "Luis Pérez" })).toHaveAttribute("href", `/clientes/${LUIS.id}`);
  });

  it("15. lista vacía", async () => {
    await abrir();
    expect(await screen.findByText("Todavía no entra nadie hoy.")).toBeInTheDocument();
  });

  it("16. después de registrar, la lista se vuelve a pedir y el total sube", async () => {
    const { llamadas } = await abrir();
    await screen.findByRole("heading", { name: "Entradas de hoy · 0" });
    await userEvent.setup().type(buscador(), "42{Enter}");

    expect(await screen.findByRole("heading", { name: "Entradas de hoy · 1" })).toBeInTheDocument();
    expect(llamadas("GET", /^\/asistencias$/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("1 hoy")).toBeInTheDocument();
  });

  it("17. Quitar → No: no manda nada", async () => {
    const { llamadas } = await abrir({ inicial: [entrada(ANA)] });
    const u = userEvent.setup();
    await u.click(await listaHoy().findByRole("button", { name: "Quitar la entrada de Ana López García" }));

    expect(listaHoy().getByText("¿Quitar la entrada de Ana López García?")).toBeInTheDocument();
    await u.click(listaHoy().getByRole("button", { name: "No" }));
    expect(llamadas("DELETE", /.*/)).toHaveLength(0);
    expect(listaHoy().getByRole("button", { name: "Quitar la entrada de Ana López García" })).toBeInTheDocument();
  });

  it("18. Quitar → Sí, quitar: DELETE, mensaje y lista actualizada", async () => {
    const { llamadas } = await abrir({ inicial: [entrada(ANA)] });
    const u = userEvent.setup();
    await u.click(await listaHoy().findByRole("button", { name: "Quitar la entrada de Ana López García" }));
    await u.click(listaHoy().getByRole("button", { name: "Sí, quitar" }));

    expect(await screen.findByText("Se quitó la entrada de Ana López García.")).toBeInTheDocument();
    expect(String(llamadas("DELETE", /.*/)[0]![0])).toContain("/asistencias/a-42");
    expect(await screen.findByText("Todavía no entra nadie hoy.")).toBeInTheDocument();
  });

  it("19. Quitar con 409 NO_ES_DE_HOY: mensaje y vuelve a pedir la lista", async () => {
    const { llamadas } = await abrir({
      inicial: [entrada(ANA)],
      alQuitar: () => ({ status: 409, cuerpo: { error: "Conflict", mensaje: "…", codigo: "NO_ES_DE_HOY" } }),
    });
    const u = userEvent.setup();
    await u.click(await listaHoy().findByRole("button", { name: "Quitar la entrada de Ana López García" }));
    const antes = llamadas("GET", /^\/asistencias$/).length;
    await u.click(listaHoy().getByRole("button", { name: "Sí, quitar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Solo se pueden quitar entradas de hoy.");
    await waitFor(() => expect(llamadas("GET", /^\/asistencias$/).length).toBeGreaterThan(antes));
  });

  it("20. Quitar con 404 (ya la quitaron en otro lado): vuelve a pedir sin mostrar error", async () => {
    const { llamadas } = await abrir({ inicial: [entrada(ANA)], alQuitar: () => ({ status: 404, cuerpo: { error: "Not Found" } }) });
    const u = userEvent.setup();
    await u.click(await listaHoy().findByRole("button", { name: "Quitar la entrada de Ana López García" }));
    const antes = llamadas("GET", /^\/asistencias$/).length;
    await u.click(listaHoy().getByRole("button", { name: "Sí, quitar" }));

    await waitFor(() => expect(llamadas("GET", /^\/asistencias$/).length).toBeGreaterThan(antes));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("22. la lista de clientes muestra el número", async () => {
    await abrir({ ruta: "/clientes" });
    const fila = (await screen.findByRole("link", { name: "López García, Ana" })).closest("tr")!;
    expect(within(fila).getByText("#42")).toBeInTheDocument();
  });
});
