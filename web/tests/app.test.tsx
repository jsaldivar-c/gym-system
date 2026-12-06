// Tests de la spec 0009 (docs/specs/0009-web-base-login.md). Cada `it` es un caso de la tabla.
// Testing Library busca como lo haría una persona: por rol y texto visible, no por clases CSS.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { crearAuthFalso, crearFetchApi, crearFetchFalso, montar, perfil, TOKEN } from "./helpers";

const usuario = () => userEvent.setup();

// El nombre del gimnasio vive en la barra lateral (spec 0021); la barra del celular lo repite.
const gimnasioEnLateral = async () => within(await screen.findByRole("complementary")).getByText("Gym Centro");

async function llenarLogin(correo = "ana@gym.test", contrasena = "una-contrasena") {
  const u = usuario();
  await u.type(await screen.findByLabelText("Correo"), correo);
  await u.type(screen.getByLabelText("Contraseña"), contrasena);
  await u.click(screen.getByRole("button", { name: "Entrar" }));
}

const ruta = () => screen.getByTestId("ruta").textContent;

describe("inicio de sesión", () => {
  it("1. sin sesión, abrir / muestra el login", async () => {
    montar();
    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeInTheDocument();
    expect(ruta()).toBe("/login");
  });

  it("2. login correcto → estructura con el gimnasio y el usuario", async () => {
    const { auth } = montar();
    await llenarLogin("  ana@gym.test ", "una-contrasena");

    expect(auth.entrar).toHaveBeenCalledWith("ana@gym.test", "una-contrasena");
    expect(await gimnasioEnLateral()).toBeInTheDocument();
    expect(screen.getByText("Ana López")).toBeInTheDocument();
    expect(screen.getByText("Recepción")).toBeInTheDocument();
    expect(ruta()).toBe("/");
  });

  it("3. credenciales incorrectas → alerta y sigue en el login", async () => {
    montar({ auth: crearAuthFalso({ alEntrar: { ok: false, motivo: "credenciales" } }) });
    await llenarLogin();

    expect(await screen.findByRole("alert")).toHaveTextContent("Correo o contraseña incorrectos.");
    expect(screen.getByRole("button", { name: "Entrar" })).toBeEnabled();
    expect(ruta()).toBe("/login");
  });

  it("4. error de red al entrar → mensaje de conexión", async () => {
    montar({ auth: crearAuthFalso({ alEntrar: { ok: false, motivo: "red" } }) });
    await llenarLogin();
    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos conectar");
  });

  it("5. mientras entra, el botón está deshabilitado y dice «Entrando…»", async () => {
    const auth = crearAuthFalso();
    let terminar!: () => void;
    auth.entrar.mockImplementationOnce(() => new Promise((ok) => (terminar = () => ok({ ok: false, motivo: "red" }))));
    montar({ auth });
    await llenarLogin();

    expect(screen.getByRole("button", { name: "Entrando…" })).toBeDisabled();
    terminar();
    expect(await screen.findByRole("button", { name: "Entrar" })).toBeEnabled();
  });
});

describe("perfil (GET /me)", () => {
  it("6. con sesión y /me 200 → estructura; la petición lleva el token", async () => {
    const { fetch } = montar({ auth: crearAuthFalso({ sesion: true }) });

    expect(await gimnasioEnLateral()).toBeInTheDocument();
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("http://api.test/me");
    expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${TOKEN}`);
  });

  it("7. /me 401 → cierra la sesión y muestra el login", async () => {
    const { auth } = montar({
      auth: crearAuthFalso({ sesion: true }),
      fetch: crearFetchFalso({ status: 401, cuerpo: { error: "Unauthorized" } }),
    });

    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeInTheDocument();
    expect(auth.salir).toHaveBeenCalled();
  });

  it("8. /me 403 → «sin acceso» con Cerrar sesión", async () => {
    const { auth } = montar({
      auth: crearAuthFalso({ sesion: true }),
      fetch: crearFetchFalso({ status: 403, cuerpo: { error: "Forbidden" } }),
    });

    expect(await screen.findByText(/no tiene acceso a este gimnasio/)).toBeInTheDocument();
    await usuario().click(screen.getByRole("button", { name: "Cerrar sesión" }));
    expect(auth.salir).toHaveBeenCalled();
    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeInTheDocument();
  });

  it("9. /me falla por red → Reintentar vuelve a pedir el perfil", async () => {
    const { fetch } = montar({
      auth: crearAuthFalso({ sesion: true }),
      fetch: crearFetchFalso("red", { status: 200, cuerpo: perfil() }),
    });

    await usuario().click(await screen.findByRole("button", { name: "Reintentar" }));
    expect(await gimnasioEnLateral()).toBeInTheDocument();
    // Solo las de /me: con el perfil, Inicio (spec 0014) pide además sus conteos.
    const pedidasDeMe = fetch.mock.calls.filter(([url]) => new URL(String(url)).pathname === "/me");
    expect(pedidasDeMe).toHaveLength(2);
  });
});

describe("navegación por rol", () => {
  const nav = async () => within(await screen.findByRole("navigation", { name: "Secciones" }));

  it("10. RECEPCION no ve Ingresos y en /ingresos ve «sin permiso»", async () => {
    montar({ ruta: "/ingresos", auth: crearAuthFalso({ sesion: true }) });

    const enlaces = (await nav()).getAllByRole("link").map((a) => a.textContent);
    expect(enlaces).toEqual(["Inicio", "Entradas", "Clientes"]);
    expect(screen.getByText("No tienes permiso para ver esta sección.")).toBeInTheDocument();
  });

  it.each(["DUENO", "ADMIN"] as const)("11. %s ve Ingresos y puede abrirla", async (rol) => {
    montar({
      ruta: "/ingresos",
      auth: crearAuthFalso({ sesion: true }),
      // /me con el perfil; el reporte (spec 0013) con un error para no depender de su forma aquí.
      fetch: crearFetchApi(() => ({ status: 500 }), perfil(rol)),
    });

    const ingresos = (await nav()).getByRole("link", { name: "Ingresos" });
    expect(ingresos).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("heading", { name: "Ingresos" })).toBeInTheDocument();
  });

  it("12. Cerrar sesión → llama a salir, borra la caché y muestra el login", async () => {
    const { auth, queryClient } = montar({ auth: crearAuthFalso({ sesion: true }) });

    await gimnasioEnLateral();
    expect(queryClient.getQueryData(["me"])).toBeDefined();
    await usuario().click(screen.getByRole("button", { name: "Cerrar sesión" }));

    expect(auth.salir).toHaveBeenCalled();
    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeInTheDocument();
    expect(queryClient.getQueryData(["me"])).toBeUndefined();
  });

  it("13. sin sesión, abrir /clientes y entrar → termina en /clientes", async () => {
    montar({ ruta: "/clientes" });
    await llenarLogin();

    expect(await screen.findByRole("heading", { name: "Clientes" })).toBeInTheDocument();
    expect(ruta()).toBe("/clientes");
  });

  it("14. con sesión, abrir /login → redirige a /", async () => {
    montar({ ruta: "/login", auth: crearAuthFalso({ sesion: true }) });
    expect(await gimnasioEnLateral()).toBeInTheDocument();
    expect(ruta()).toBe("/");
  });

  it("15. ruta desconocida → «Esta página no existe»", async () => {
    montar({ ruta: "/no-existe", auth: crearAuthFalso({ sesion: true }) });
    expect(await screen.findByRole("heading", { name: "Esta página no existe" })).toBeInTheDocument();
  });
});

describe("estado de carga", () => {
  it("mientras llega el perfil se anuncia «Cargando…»", async () => {
    montar({ auth: crearAuthFalso({ sesion: true }) });
    expect(screen.getByRole("status")).toHaveTextContent("Cargando…");
    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
  });
});
