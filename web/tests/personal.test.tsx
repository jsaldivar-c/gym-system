// Tests de la spec 0019 (docs/specs/0019-web-personal.md): la pantalla del personal.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { armarCambiosMiembro, rolesQuePuedeDar, type Miembro } from "../src/personal/formulario";
import type { Rol } from "../src/sesion/sesion-context";
import { crearAuthFalso, crearFetchApi, montar, perfil, type Respuesta } from "./helpers";

// perfil() de los helpers tiene este id: es "yo".
const YO = perfil().id;
const ROSA: Miembro = { id: "a1", nombre: "Rosa Méndez", email: "rosa@gym.test", rol: "ADMIN", activo: true };
const LUIS: Miembro = { id: "a2", nombre: "Luis Pérez", email: "luis@gym.test", rol: "RECEPCION", activo: true };
const EX: Miembro = { id: "a3", nombre: "Ex Empleado", email: "ex@gym.test", rol: "RECEPCION", activo: false };
const personal = (rol: Rol): Miembro[] => [{ id: YO, nombre: "Ana López", email: "ana@gym.test", rol, activo: true }, LUIS, ROSA, EX];

interface Opciones {
  rol?: Rol;
  ruta?: string;
  escribir?: (metodo: string, ruta: string, cuerpo: unknown) => Respuesta;
}

function abrir({ rol = "ADMIN", ruta = "/personal", escribir = () => ({ status: 200, cuerpo: LUIS }) }: Opciones = {}) {
  const fetch = crearFetchApi((url, init) => {
    const metodo = init?.method ?? "GET";
    if (metodo !== "GET") return escribir(metodo, url.pathname, JSON.parse(String(init?.body)));
    if (url.pathname === "/staff") return { status: 200, cuerpo: { data: personal(rol) } };
    return { status: 404, cuerpo: { error: "Not Found" } };
  }, perfil(rol));
  const montaje = montar({ ruta, auth: crearAuthFalso({ sesion: true }), fetch });
  const escrituras = () =>
    fetch.mock.calls
      .filter(([, init]) => (init?.method ?? "GET") !== "GET")
      .map(([u, init]) => ({ metodo: init?.method, ruta: new URL(String(u)).pathname, cuerpo: JSON.parse(String(init?.body)) }));
  const pedidasDeMe = () => fetch.mock.calls.filter(([u]) => new URL(String(u)).pathname === "/me").length;
  return { ...montaje, escrituras, pedidasDeMe };
}

const u = () => userEvent.setup();
const ruta = () => screen.getByTestId("ruta").textContent;
const rolSelect = () => screen.getByRole("combobox", { name: "Rol" });
const opciones = () => within(rolSelect()).getAllByRole("option").map((o) => o.textContent);

describe("personal: lista y permisos", () => {
  it("1. RECEPCION no ve «Personal» y en /personal ve «sin permiso»", async () => {
    abrir({ rol: "RECEPCION" });
    const nav = within(await screen.findByRole("navigation", { name: "Secciones" }));
    expect(nav.queryByRole("link", { name: "Personal" })).not.toBeInTheDocument();
    expect(screen.getByText("No tienes permiso para ver esta sección.")).toBeInTheDocument();
  });

  it("2. ADMIN ve a todos con correo, rol, baja y «Tú»; Editar en todas", async () => {
    abrir();
    const lista = await screen.findByRole("list", { name: "Personal" });
    const filas = within(lista).getAllByRole("listitem");
    expect(filas[0]).toHaveTextContent("Ana LópezTú Administraciónana@gym.test");
    expect(filas[3]).toHaveTextContent("Recepción · Dado de baja");
    expect(within(lista).getAllByRole("link", { name: /^Editar a/ })).toHaveLength(4);
  });

  it("3. DUENO no ve Editar en los ADMIN ni el rol Administración al invitar", async () => {
    abrir({ rol: "DUENO" });
    await screen.findByRole("list", { name: "Personal" });
    expect(screen.queryByRole("link", { name: "Editar a Rosa Méndez" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Editar a Luis Pérez" })).toBeInTheDocument();

    await u().click(screen.getByRole("link", { name: "Invitar" }));
    expect(opciones()).toEqual(["Dueño", "Recepción"]);
  });
});

describe("personal: invitar", () => {
  it("4. manda nombre, correo y rol; vuelve con «Invitación enviada a …»", async () => {
    const { escrituras } = abrir({
      ruta: "/personal/nuevo",
      escribir: () => ({ status: 201, cuerpo: { ...LUIS, id: "n1", email: "luisa@correo.com" } }),
    });
    const usuario = u();
    await usuario.type(await screen.findByRole("textbox", { name: "Nombre" }), " Luisa ");
    await usuario.type(screen.getByRole("textbox", { name: /^Correo/ }), "luisa@correo.com");
    await usuario.selectOptions(rolSelect(), "Dueño");
    await usuario.click(screen.getByRole("button", { name: "Enviar invitación" }));

    expect(await screen.findByText("Invitación enviada a luisa@correo.com.")).toBeInTheDocument();
    expect(ruta()).toBe("/personal");
    expect(escrituras()).toEqual([{ metodo: "POST", ruta: "/staff", cuerpo: { nombre: "Luisa", email: "luisa@correo.com", rol: "DUENO" } }]);
  });

  it("5. vacío → mensajes y ningún POST", async () => {
    const { escrituras } = abrir({ ruta: "/personal/nuevo" });
    await u().click(await screen.findByRole("button", { name: "Enviar invitación" }));
    expect(screen.getByText("Escribe el nombre")).toBeInTheDocument();
    expect(screen.getByText("Escribe el correo")).toBeInTheDocument();
    expect(escrituras()).toHaveLength(0);
  });

  it.each([
    [409, { error: "Conflict", mensaje: "Ese correo ya tiene una cuenta." }, "Ese correo ya tiene una cuenta."],
    [502, { error: "Bad Gateway" }, "No pudimos enviar la invitación. Inténtalo en unos minutos."],
  ])("6 y 7. %i → su mensaje; conserva lo capturado", async (status, cuerpo, mensaje) => {
    abrir({ ruta: "/personal/nuevo", escribir: () => ({ status, cuerpo }) });
    const usuario = u();
    await usuario.type(await screen.findByRole("textbox", { name: "Nombre" }), "Luisa");
    await usuario.type(screen.getByRole("textbox", { name: /^Correo/ }), "luisa@correo.com");
    await usuario.click(screen.getByRole("button", { name: "Enviar invitación" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(mensaje);
    expect(screen.getByRole("textbox", { name: "Nombre" })).toHaveValue("Luisa");
  });
});

describe("personal: editar", () => {
  const editar = (id: string, opciones: Opciones = {}) => abrir({ ruta: `/personal/${id}/editar`, ...opciones });

  it("8. cambiar el rol de otro → PATCH { rol }", async () => {
    const { escrituras } = editar(LUIS.id);
    const usuario = u();
    await screen.findByRole("heading", { name: "Editar a Luis Pérez" });
    await usuario.selectOptions(rolSelect(), "Dueño");
    await usuario.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("Cambios guardados.")).toBeInTheDocument();
    expect(escrituras()).toEqual([{ metodo: "PATCH", ruta: `/staff/${LUIS.id}`, cuerpo: { rol: "DUENO" } }]);
  });

  it("9. dar de baja → PATCH { activo: false }", async () => {
    const { escrituras } = editar(LUIS.id);
    const usuario = u();
    await usuario.click(await screen.findByRole("checkbox", { name: "Puede entrar al sistema" }));
    await usuario.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(escrituras()).toEqual([{ metodo: "PATCH", ruta: `/staff/${LUIS.id}`, cuerpo: { activo: false } }]));
  });

  it("10. mi propio perfil: rol y casilla deshabilitados; cambiar mi nombre refresca /me", async () => {
    const { escrituras, pedidasDeMe } = editar(YO);
    expect(await screen.findByText("No puedes cambiar tu propio rol ni darte de baja.")).toBeInTheDocument();
    expect(rolSelect()).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Puede entrar al sistema" })).toBeDisabled();

    const antes = pedidasDeMe();
    const usuario = u();
    await usuario.type(screen.getByRole("textbox", { name: "Nombre" }), " G.");
    await usuario.click(screen.getByRole("button", { name: "Guardar" }));
    await screen.findByText("Cambios guardados.");
    expect(escrituras()).toEqual([{ metodo: "PATCH", ruta: `/staff/${YO}`, cuerpo: { nombre: "Ana López G." } }]);
    await waitFor(() => expect(pedidasDeMe()).toBeGreaterThan(antes));
  });

  it("11. 409 del último admin → el mensaje de la API", async () => {
    editar(ROSA.id, { escribir: () => ({ status: 409, cuerpo: { error: "Conflict", mensaje: "El gimnasio necesita al menos un administrador activo." } }) });
    const usuario = u();
    await usuario.click(await screen.findByRole("checkbox", { name: "Puede entrar al sistema" }));
    await usuario.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("El gimnasio necesita al menos un administrador activo.");
  });

  it("12. sin cambios no manda nada y regresa", async () => {
    const { escrituras } = editar(LUIS.id);
    await u().click(await screen.findByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(ruta()).toBe("/personal"));
    expect(escrituras()).toHaveLength(0);
  });

  it("3b. un DUENO que abre la edición de un ADMIN por URL no ve el formulario", async () => {
    editar(ROSA.id, { rol: "DUENO" });
    expect(await screen.findByRole("heading", { name: "No puedes editar a esta persona" })).toBeInTheDocument();
  });
});

describe("personal: funciones puras", () => {
  it("rolesQuePuedeDar y armarCambiosMiembro", () => {
    expect(rolesQuePuedeDar("ADMIN")).toEqual(["ADMIN", "DUENO", "RECEPCION"]);
    expect(rolesQuePuedeDar("DUENO")).toEqual(["DUENO", "RECEPCION"]);
    const antes = { nombre: "Luis", rol: "RECEPCION" as Rol, activo: true };
    expect(armarCambiosMiembro(antes, { ...antes, nombre: " Luis " })).toEqual({});
    expect(armarCambiosMiembro(antes, { ...antes, rol: "DUENO", activo: false })).toEqual({ rol: "DUENO", activo: false });
  });
});
