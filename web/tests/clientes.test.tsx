// Tests de la spec 0010 (docs/specs/0010-web-lista-clientes.md). Cada `it` es un caso de la tabla.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { ClienteConEstado, EstadoCliente } from "../src/clientes/tipos";
import { crearAuthFalso, crearFetchApi, montar } from "./helpers";

let n = 0;
function cliente(nombres: string, apellidos: string, estado: Partial<EstadoCliente> = {}): ClienteConEstado {
  n += 1;
  return {
    id: `7c1e0000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    numero: n,
    nombres,
    apellidos,
    telefono: `55123456${String(n).padStart(2, "0")}`,
    email: null,
    fechaNacimiento: null,
    fechaInscripcion: "2026-01-10",
    contactoEmergencia: null,
    notas: null,
    estado: { estado: "ACTIVO", diasRestantes: 20, fechaFin: "2026-12-18", membresiaId: "m", ...estado },
  };
}

const pagina = (data: ClienteConEstado[], total = data.length, numero = 1) => ({
  status: 200,
  cuerpo: { data, meta: { pagina: numero, porPagina: 20, total } },
});

const ANA = cliente("Ana", "López García", { estado: "POR_VENCER", diasRestantes: 3 });
const LUIS = cliente("Luis", "Pérez", { estado: "VENCIDO", diasRestantes: -5 });
const SOFI = cliente("Sofía", "Ruiz", { estado: "SIN_MEMBRESIA", diasRestantes: null, fechaFin: null, membresiaId: null });

/** Monta /clientes con sesión. `responder` decide qué devuelve GET /clientes. */
function abrir(ruta = "/clientes", responder: Parameters<typeof crearFetchApi>[0] = () => pagina([ANA, LUIS, SOFI])) {
  const fetch = crearFetchApi(responder);
  const montaje = montar({ ruta, auth: crearAuthFalso({ sesion: true }), fetch });
  /** Las peticiones a /clientes, como URLSearchParams, en orden. */
  const pedidas = () =>
    fetch.mock.calls.map(([u]) => new URL(String(u))).filter((u) => u.pathname === "/clientes").map((u) => u.searchParams);
  return { ...montaje, pedidas };
}

const ruta = () => screen.getByTestId("ruta").textContent;
const filas = () => within(screen.getByRole("table")).getAllByRole("row").slice(1); // sin el encabezado

describe("lista de clientes", () => {
  it("1. pide la página 1 y muestra nombre, teléfono con formato y badge", async () => {
    const { pedidas } = abrir();

    expect(await screen.findByRole("link", { name: "López García, Ana" })).toBeInTheDocument();
    expect(pedidas()[0]!.toString()).toBe("pagina=1&porPagina=20");
    const [ana] = filas();
    expect(within(ana!).getByText(/^\(55\) 1234-56\d\d$/)).toBeInTheDocument();
    expect(within(ana!).getByText("Por vencer")).toBeInTheDocument();
    expect(within(ana!).getByText("Vence en 3 días")).toBeInTheDocument();
  });

  it("2. cada estado con su palabra y su detalle", async () => {
    abrir();
    await screen.findByRole("table");
    const textos = filas().map((f) => within(f).getAllByRole("cell").at(-1)!.textContent);
    expect(textos).toEqual(["Por vencerVence en 3 días", "VencidoVenció hace 5 días", "Sin membresíaNunca ha pagado"]);
  });

  it("3. buscar: una sola petición al dejar de escribir y la URL cambia", async () => {
    const { pedidas } = abrir();
    await screen.findByRole("table");

    await userEvent.setup().type(screen.getByRole("searchbox", { name: "Buscar por nombre, teléfono o número" }), "lop");

    await waitFor(() => expect(pedidas().at(-1)!.get("buscar")).toBe("lop"));
    expect(pedidas().filter((p) => p.has("buscar"))).toHaveLength(1); // ni "l" ni "lo"
    expect(ruta()).toBe("/clientes?buscar=lop");
  });

  it("4. elegir Vencidos filtra, cambia la URL y marca el filtro", async () => {
    const { pedidas } = abrir();
    await screen.findByRole("table");

    const filtros = within(screen.getByRole("navigation", { name: "Filtrar por estado" }));
    expect(filtros.getByRole("link", { name: "Todos" })).toHaveAttribute("aria-current", "true");
    await userEvent.setup().click(filtros.getByRole("link", { name: "Vencidos" }));

    await waitFor(() => expect(pedidas().at(-1)!.get("estado")).toBe("VENCIDO"));
    expect(ruta()).toBe("/clientes?estado=VENCIDO");
    expect(filtros.getByRole("link", { name: "Vencidos" })).toHaveAttribute("aria-current", "true");
    expect(filtros.getByRole("link", { name: "Todos" })).not.toHaveAttribute("aria-current");
  });

  it("5. una URL con filtros llega completa a la API y al buscador", async () => {
    const { pedidas } = abrir("/clientes?estado=VENCIDO&buscar=lop&pagina=2", () => pagina([LUIS], 21, 2));
    await screen.findByRole("table");

    expect(pedidas()[0]!.toString()).toBe("buscar=lop&estado=VENCIDO&pagina=2&porPagina=20");
    expect(screen.getByRole("searchbox")).toHaveValue("lop");
  });

  it("6. valores inválidos en la URL se ignoran", async () => {
    const { pedidas } = abrir("/clientes?estado=OTRO&pagina=abc");
    await screen.findByRole("table");
    expect(pedidas()[0]!.toString()).toBe("pagina=1&porPagina=20");
  });

  it("7. Siguiente y Anterior; sin Anterior en la primera ni Siguiente en la última", async () => {
    abrir("/clientes", (url) => pagina([ANA], 45, Number(url.searchParams.get("pagina"))));
    const paginacion = () => within(screen.getByRole("navigation", { name: "Paginación" }));
    const u = userEvent.setup();

    expect(await screen.findByText("Página 1 de 3")).toBeInTheDocument();
    expect(paginacion().queryByRole("link", { name: "Anterior" })).not.toBeInTheDocument();

    await u.click(paginacion().getByRole("link", { name: "Siguiente" }));
    expect(await screen.findByText("Página 2 de 3")).toBeInTheDocument();
    await u.click(paginacion().getByRole("link", { name: "Siguiente" }));
    expect(await screen.findByText("Página 3 de 3")).toBeInTheDocument();
    expect(paginacion().queryByRole("link", { name: "Siguiente" })).not.toBeInTheDocument();

    await u.click(paginacion().getByRole("link", { name: "Anterior" }));
    expect(await screen.findByText("Página 2 de 3")).toBeInTheDocument();
    expect(ruta()).toBe("/clientes?pagina=2");
  });

  it("8. cambiar el filtro en la página 3 regresa a la 1", async () => {
    abrir("/clientes?pagina=3", () => pagina([ANA], 60, 3));
    await screen.findByRole("table");
    await userEvent.setup().click(screen.getByRole("link", { name: "Por vencer" }));
    expect(ruta()).toBe("/clientes?estado=POR_VENCER");
  });

  it.each([
    [1, "1 cliente"],
    [137, "137 clientes"],
    [1250, "1,250 clientes"],
  ])("9. total %i → «%s»", async (total, texto) => {
    abrir("/clientes", () => pagina([ANA], total));
    expect(await screen.findByText(texto)).toBeInTheDocument();
  });

  it("10. gimnasio sin clientes", async () => {
    abrir("/clientes", () => pagina([]));
    expect(await screen.findByText("Aún no hay clientes registrados.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Quitar filtros" })).not.toBeInTheDocument();
  });

  it("11. sin resultados con filtros → Quitar filtros limpia la URL", async () => {
    const { pedidas } = abrir("/clientes?buscar=zzz&estado=VENCIDO", (url) =>
      url.searchParams.has("buscar") ? pagina([]) : pagina([ANA]),
    );

    await userEvent.setup().click(await screen.findByRole("link", { name: "Quitar filtros" }));
    expect(await screen.findByRole("link", { name: "López García, Ana" })).toBeInTheDocument();
    expect(ruta()).toBe("/clientes");
    expect(screen.getByRole("searchbox")).toHaveValue("");
    expect(pedidas().at(-1)!.toString()).toBe("pagina=1&porPagina=20");
  });

  it("12. página más allá del final → enlace a la página 1", async () => {
    abrir("/clientes?pagina=99", (url) => (url.searchParams.get("pagina") === "99" ? pagina([], 3, 99) : pagina([ANA, LUIS, SOFI])));
    await userEvent.setup().click(await screen.findByRole("link", { name: "Ir a la página 1" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(ruta()).toBe("/clientes");
  });

  it("13. error del servidor → mensaje y Reintentar", async () => {
    let falla = true;
    const { pedidas } = abrir("/clientes", () => (falla ? { status: 500, cuerpo: { error: "Internal Server Error" } } : pagina([ANA])));

    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos cargar los clientes.");
    falla = false;
    await userEvent.setup().click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("link", { name: "López García, Ana" })).toBeInTheDocument();
    expect(pedidas()).toHaveLength(2);
  });

  it("14. el nombre enlaza a la ficha", async () => {
    abrir();
    expect(await screen.findByRole("link", { name: "López García, Ana" })).toHaveAttribute("href", `/clientes/${ANA.id}`);
  });

  it("401 en la lista → la sesión se cierra y aparece el login", async () => {
    const { auth } = abrir("/clientes", () => ({ status: 401, cuerpo: { error: "Unauthorized" } }));
    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeInTheDocument();
    expect(auth.salir).toHaveBeenCalled();
  });

  it("primera carga: «Cargando clientes…»", async () => {
    abrir();
    expect(await screen.findByText("Cargando clientes…")).toHaveAttribute("role", "status");
    await screen.findByRole("table");
  });
});
