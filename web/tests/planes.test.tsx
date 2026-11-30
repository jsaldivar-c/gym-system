// Tests de la spec 0017 (docs/specs/0017-web-planes.md): la pantalla de planes.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Plan } from "../src/clientes/tipos";
import { armarCambiosPlan, duracionTexto, limpiarPrecio, mismoPrecio, PLAN_VACIO } from "../src/planes/formulario";
import type { Rol } from "../src/sesion/sesion-context";
import { crearAuthFalso, crearFetchApi, montar, perfil, type Respuesta } from "./helpers";

const MENSUAL: Plan = { id: "p1", nombre: "Mensual", precio: "550.00", duracionMeses: 1, activo: true };
const ANUAL: Plan = { id: "p2", nombre: "Anual", precio: "5000.00", duracionMeses: 12, activo: false };

interface Opciones {
  rol?: Rol;
  ruta?: string;
  planes?: Plan[];
  guardar?: (metodo: string, ruta: string, cuerpo: unknown) => Respuesta;
}

function abrir({ rol = "DUENO", ruta = "/planes", planes = [MENSUAL, ANUAL], guardar = () => ({ status: 200, cuerpo: MENSUAL }) }: Opciones = {}) {
  const fetch = crearFetchApi((url, init) => {
    const metodo = init?.method ?? "GET";
    if (metodo !== "GET") return guardar(metodo, url.pathname, JSON.parse(String(init?.body)));
    if (url.pathname === "/planes") return { status: 200, cuerpo: { data: planes } };
    return { status: 404, cuerpo: { error: "Not Found" } };
  }, perfil(rol));
  const montaje = montar({ ruta, auth: crearAuthFalso({ sesion: true }), fetch });
  const escrituras = () =>
    fetch.mock.calls
      .filter(([, init]) => (init?.method ?? "GET") !== "GET")
      .map(([u, init]) => ({ metodo: init?.method, ruta: new URL(String(u)).pathname, cuerpo: JSON.parse(String(init?.body)) }));
  const listas = () => fetch.mock.calls.filter(([u]) => new URL(String(u)).pathname === "/planes").length;
  return { ...montaje, escrituras, listas };
}

const u = () => userEvent.setup();
const ruta = () => screen.getByTestId("ruta").textContent;
const caja = (nombre: string | RegExp) => screen.getByRole("textbox", { name: nombre });
const guardar = (usuario: ReturnType<typeof u>) => usuario.click(screen.getByRole("button", { name: "Guardar" }));

describe("planes: lista y permisos", () => {
  it("1. RECEPCION no ve «Planes» y en /planes ve «sin permiso»", async () => {
    abrir({ rol: "RECEPCION" });
    const nav = within(await screen.findByRole("navigation", { name: "Secciones" }));
    expect(nav.queryByRole("link", { name: "Planes" })).not.toBeInTheDocument();
    expect(screen.getByText("No tienes permiso para ver esta sección.")).toBeInTheDocument();
  });

  it("1b. RECEPCION tampoco puede abrir /planes/nuevo", async () => {
    abrir({ rol: "RECEPCION", ruta: "/planes/nuevo" });
    expect(await screen.findByText("No tienes permiso para ver esta sección.")).toBeInTheDocument();
  });

  it("2. DUENO ve la lista con inactivos, duración y precio", async () => {
    abrir();
    // La lista de planes (no la de la navegación): la que contiene "Editar Mensual".
    const lista = (await screen.findByRole("link", { name: "Editar Mensual" })).closest("ul")!;
    const filas = within(lista).getAllByRole("listitem");
    expect(filas[0]).toHaveTextContent("Mensual Activo1 mes · $550.00");
    expect(filas[1]).toHaveTextContent("Anual Inactivo12 meses · $5,000.00");
    expect(within(filas[1]!).getByRole("link", { name: "Editar Anual" })).toHaveAttribute("href", "/planes/p2/editar");
  });

  it("3. sin planes invita a crear el primero", async () => {
    abrir({ planes: [] });
    expect(await screen.findByText("Aún no hay planes. Crea el primero para poder cobrar.")).toBeInTheDocument();
  });
});

describe("planes: crear", () => {
  it("4. manda el precio limpio y la duración como número; vuelve con «Plan creado.»", async () => {
    const { escrituras, listas } = abrir({ ruta: "/planes/nuevo", guardar: () => ({ status: 201, cuerpo: MENSUAL }) });
    const usuario = u();
    await usuario.type(await screen.findByRole("textbox", { name: "Nombre" }), " Trimestral ");
    await usuario.type(caja("Precio"), "$1,500");
    await usuario.selectOptions(screen.getByRole("combobox", { name: "Duración" }), "3 meses");
    // Al crear, el plan nace activo: no hay casilla.
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    await guardar(usuario);

    expect(await screen.findByText("Plan creado.")).toBeInTheDocument();
    expect(ruta()).toBe("/planes");
    expect(escrituras()).toEqual([{ metodo: "POST", ruta: "/planes", cuerpo: { nombre: "Trimestral", precio: "1500", duracionMeses: 3 } }]);
    expect(listas()).toBeGreaterThan(0);
  });

  it("5. vacío → mensajes de nombre y precio; ningún POST", async () => {
    const { escrituras } = abrir({ ruta: "/planes/nuevo" });
    const usuario = u();
    await screen.findByRole("heading", { name: "Nuevo plan" });
    await guardar(usuario);
    expect(screen.getByText("Escribe el nombre")).toBeInTheDocument();
    expect(screen.getByText("Escribe el precio")).toBeInTheDocument();
    expect(escrituras()).toHaveLength(0);
  });

  it("6. 409 → el mensaje de la API; conserva lo capturado", async () => {
    abrir({ ruta: "/planes/nuevo", guardar: () => ({ status: 409, cuerpo: { error: "Conflict", mensaje: 'Ya existe un plan llamado "Mensual"' } }) });
    const usuario = u();
    await usuario.type(await screen.findByRole("textbox", { name: "Nombre" }), "mensual");
    await usuario.type(caja("Precio"), "500");
    await guardar(usuario);
    expect(await screen.findByRole("alert")).toHaveTextContent('Ya existe un plan llamado "Mensual"');
    expect(caja("Nombre")).toHaveValue("mensual");
  });
});

describe("planes: editar", () => {
  const editar = (opciones: Opciones = {}) => abrir({ ruta: "/planes/p1/editar", ...opciones });
  const listo = () => screen.findByRole("heading", { name: "Editar Mensual" });

  it("7. cambiar solo el precio → PATCH { precio }; avisa que no cambia lo ya pagado", async () => {
    const { escrituras } = editar();
    await listo();
    expect(screen.getByText("Cambiar el precio no cambia lo que ya pagaron tus clientes.")).toBeInTheDocument();
    const usuario = u();
    await usuario.clear(caja(/^Precio/));
    await usuario.type(caja(/^Precio/), "600");
    await guardar(usuario);
    await waitFor(() => expect(escrituras()).toEqual([{ metodo: "PATCH", ruta: "/planes/p1", cuerpo: { precio: "600" } }]));
  });

  it("8. desmarcar «Disponible» → PATCH { activo: false }", async () => {
    const { escrituras } = editar();
    await listo();
    const usuario = u();
    await usuario.click(screen.getByRole("checkbox", { name: "Disponible para nuevas membresías" }));
    await guardar(usuario);
    await waitFor(() => expect(escrituras()).toEqual([{ metodo: "PATCH", ruta: "/planes/p1", cuerpo: { activo: false } }]));
  });

  it("9. sin cambios (550.00 → 550) no manda nada y regresa", async () => {
    const { escrituras } = editar();
    await listo();
    const usuario = u();
    await usuario.clear(caja(/^Precio/));
    await usuario.type(caja(/^Precio/), "550");
    await guardar(usuario);
    await waitFor(() => expect(ruta()).toBe("/planes"));
    expect(escrituras()).toHaveLength(0);
  });

  it("10. éxito → «Plan actualizado.» y vuelve a pedir la lista", async () => {
    const { listas } = editar();
    await listo();
    const antes = listas();
    const usuario = u();
    await usuario.type(caja("Nombre"), " plus");
    await guardar(usuario);
    expect(await screen.findByText("Plan actualizado.")).toBeInTheDocument();
    await waitFor(() => expect(listas()).toBeGreaterThan(antes));
  });

  it("11. 400 en precio → el mensaje junto a Precio", async () => {
    editar({ guardar: () => ({ status: 400, cuerpo: { error: "Bad Request", detalles: [{ campo: "precio", mensaje: "Debe ser mayor que 0" }] } }) });
    await listo();
    const usuario = u();
    await usuario.clear(caja(/^Precio/));
    await usuario.type(caja(/^Precio/), "0");
    await guardar(usuario);
    expect(await screen.findByText("Debe ser mayor que 0")).toBeInTheDocument();
  });

  it("12. un plan que no existe", async () => {
    abrir({ ruta: "/planes/nada/editar" });
    expect(await screen.findByRole("heading", { name: "Este plan no existe" })).toBeInTheDocument();
  });
});

describe("planes: funciones puras", () => {
  it("13. limpiarPrecio, mismoPrecio y duracionTexto", () => {
    expect(limpiarPrecio(" $1,500.50 ")).toBe("1500.50");
    expect(mismoPrecio("550", "550.00")).toBe(true);
    expect(mismoPrecio("0550.5", "550.50")).toBe(true);
    expect(mismoPrecio("550.01", "550.00")).toBe(false);
    expect(mismoPrecio("abc", "550.00")).toBe(false);
    expect(duracionTexto(1)).toBe("1 mes");
    expect(duracionTexto(12)).toBe("12 meses");
  });

  it("13. armarCambiosPlan: solo lo que cambió", () => {
    const antes = { ...PLAN_VACIO, nombre: "Mensual", precio: "550.00" };
    expect(armarCambiosPlan(antes, { ...antes, nombre: " Mensual ", precio: "$550" })).toEqual({});
    expect(armarCambiosPlan(antes, { ...antes, duracionMeses: 2, activo: false })).toEqual({ duracionMeses: 2, activo: false });
  });
});
