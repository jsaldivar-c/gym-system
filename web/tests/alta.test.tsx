// Tests de la spec 0012 (docs/specs/0012-web-alta-cliente.md): alta de cliente.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { armarCuerpo, CAMPOS_VACIOS } from "../src/clientes/alta";
import type { ClienteConEstado } from "../src/clientes/tipos";
import { crearAuthFalso, crearFetchApi, montar, type Respuesta } from "./helpers";

const ID = "7c1e0000-0000-4000-8000-000000000009";

const creado = {
  id: ID,
  numero: 5,
  nombres: "Ana",
  apellidos: "López García",
  telefono: "5512345678",
  email: null,
  fechaNacimiento: null,
  fechaInscripcion: "2026-11-29",
  contactoEmergencia: null,
  notas: null,
};

const conEstado: ClienteConEstado = {
  ...creado,
  estado: { estado: "SIN_MEMBRESIA", diasRestantes: null, fechaFin: null, membresiaId: null },
};

const ok = (cuerpo: unknown): Respuesta => ({ status: 200, cuerpo });

/** Monta la app con sesión. `alta` decide qué responde el POST /clientes. */
function abrir(ruta = "/clientes/nuevo", alta: (cuerpo: unknown) => Respuesta | Promise<Respuesta> = () => ({ status: 201, cuerpo: creado })) {
  const fetch = crearFetchApi((url, init) => {
    if (init?.method === "POST" && url.pathname === "/clientes") return alta(JSON.parse(String(init.body)));
    if (url.pathname === "/clientes") return ok({ data: [], meta: { pagina: 1, porPagina: 20, total: 0 } });
    if (url.pathname === `/clientes/${ID}`) return ok(conEstado);
    if (url.pathname === `/clientes/${ID}/membresias`) return ok({ estado: conEstado.estado, data: [] });
    if (url.pathname === "/planes") return ok({ data: [] });
    return { status: 404, cuerpo: { error: "Not Found" } };
  });
  const montaje = montar({ ruta, auth: crearAuthFalso({ sesion: true }), fetch });
  const posts = () => fetch.mock.calls.filter(([, init]) => init?.method === "POST").map(([, init]) => JSON.parse(String(init?.body)));
  return { ...montaje, posts };
}

const ruta = () => screen.getByTestId("ruta").textContent;
const u = () => userEvent.setup();
const campo = (nombre: string | RegExp) => screen.getByRole("textbox", { name: nombre });

/** Llena los tres obligatorios. */
async function llenarObligatorios(usuario: ReturnType<typeof u>) {
  await usuario.type(await screen.findByRole("textbox", { name: "Nombre(s)" }), "Ana");
  await usuario.type(campo("Apellidos"), "López García");
  await usuario.type(campo("Teléfono"), "(55) 1234-5678");
}

describe("alta de cliente", () => {
  it("1. la lista tiene «Nuevo cliente» y lleva a /clientes/nuevo", async () => {
    abrir("/clientes");
    await u().click(await screen.findByRole("link", { name: "Nuevo cliente" }));
    expect(ruta()).toBe("/clientes/nuevo");
    expect(await screen.findByRole("heading", { name: "Nuevo cliente" })).toBeInTheDocument();
  });

  it("2. obligatorios visibles; los opcionales plegados", async () => {
    abrir();
    expect(await screen.findByRole("textbox", { name: "Nombre(s)" })).toBeVisible();
    expect(campo("Apellidos")).toBeVisible();
    expect(campo("Teléfono")).toBeVisible();
    expect(screen.getByText("Más datos (opcional)").closest("details")).not.toHaveAttribute("open");
  });

  it("3. registrar vacío → los tres mensajes y ningún POST", async () => {
    const { posts } = abrir();
    await u().click(await screen.findByRole("button", { name: "Registrar" }));

    expect(screen.getByText("Escribe el nombre")).toBeInTheDocument();
    expect(screen.getByText("Escribe los apellidos")).toBeInTheDocument();
    expect(screen.getByText("Escribe el teléfono")).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it("4. solo obligatorios → POST sin opcionales vacíos", async () => {
    const { posts } = abrir();
    const usuario = u();
    await llenarObligatorios(usuario);
    await usuario.click(screen.getByRole("button", { name: "Registrar" }));

    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0]).toEqual({ nombres: "Ana", apellidos: "López García", telefono: "(55) 1234-5678" });
  });

  it("5. con opcionales → los manda limpios y agrupa el contacto de emergencia", async () => {
    const { posts } = abrir();
    const usuario = u();
    await llenarObligatorios(usuario);
    await usuario.click(screen.getByText("Más datos (opcional)"));
    await usuario.type(campo("Email"), "  Ana@Mail.com ");
    await usuario.type(screen.getByLabelText("Fecha de nacimiento"), "1990-05-14");
    await usuario.type(campo("Nombre del contacto"), "Luis López");
    await usuario.type(campo("Teléfono del contacto"), "55 8765 4321");
    await usuario.type(campo(/Notas/), "Prefiere la tarde");
    await usuario.click(screen.getByRole("button", { name: "Registrar" }));

    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0]).toEqual({
      nombres: "Ana",
      apellidos: "López García",
      telefono: "(55) 1234-5678",
      email: "Ana@Mail.com", // las minúsculas las pone la API
      fechaNacimiento: "1990-05-14",
      contactoEmergencia: { nombre: "Luis López", telefono: "55 8765 4321" },
      notas: "Prefiere la tarde",
    });
  });

  it("6. éxito → va al cobro, avisa e invalida la lista en caché", async () => {
    const { queryClient } = abrir("/clientes");
    const usuario = u();
    await usuario.click(await screen.findByRole("link", { name: "Nuevo cliente" }));
    await llenarObligatorios(usuario);
    await usuario.click(screen.getByRole("button", { name: "Registrar" }));

    expect(await screen.findByText("Cliente registrado con el número #5. Anótalo en su tarjeta y cobra su primera membresía.")).toBeInTheDocument();
    expect(ruta()).toBe(`/clientes/${ID}/cobrar`);
    // La lista ya no está en pantalla: queda marcada como vieja y se vuelve a pedir al regresar a ella.
    const lista = queryClient.getQueryCache().findAll({ queryKey: ["clientes"] });
    expect(lista.length).toBeGreaterThan(0);
    expect(lista.every((q) => q.state.isInvalidated)).toBe(true);
  });

  it("7. doble clic → un solo POST; el botón dice «Registrando…»", async () => {
    let responder!: (r: Respuesta) => void;
    const { posts } = abrir(undefined, () => new Promise<Respuesta>((r) => (responder = r)));
    const usuario = u();
    await llenarObligatorios(usuario);

    await usuario.dblClick(screen.getByRole("button", { name: "Registrar" }));
    expect(await screen.findByRole("button", { name: "Registrando…" })).toBeDisabled();
    responder({ status: 201, cuerpo: creado });
    await screen.findByText(/Cliente registrado/);
    expect(posts()).toHaveLength(1);
  });

  it("8. 400 en telefono → el mensaje junto a Teléfono", async () => {
    abrir(undefined, () => ({
      status: 400,
      cuerpo: { error: "Bad Request", detalles: [{ campo: "telefono", mensaje: "Debe ser un teléfono de 10 dígitos" }] },
    }));
    const usuario = u();
    await llenarObligatorios(usuario);
    await usuario.click(screen.getByRole("button", { name: "Registrar" }));

    const etiqueta = (await screen.findByText("Debe ser un teléfono de 10 dígitos")).closest("label");
    expect(within(etiqueta!).getByRole("textbox")).toHaveAttribute("name", "telefono");
  });

  it("9. 400 en contactoEmergencia.telefono → abre «Más datos» y lo muestra junto al campo", async () => {
    abrir(undefined, () => ({
      status: 400,
      cuerpo: { error: "Bad Request", detalles: [{ campo: "contactoEmergencia.telefono", mensaje: "Debe ser un teléfono de 10 dígitos" }] },
    }));
    const usuario = u();
    await llenarObligatorios(usuario);
    await usuario.click(screen.getByRole("button", { name: "Registrar" }));

    const mensaje = await screen.findByText("Debe ser un teléfono de 10 dígitos");
    expect(screen.getByText("Más datos (opcional)").closest("details")).toHaveAttribute("open");
    expect(within(mensaje.closest("label")!).getByRole("textbox")).toHaveAttribute("name", "contactoTelefono");
  });

  it("10. 409 → aviso con enlace a la ficha existente y conserva lo capturado", async () => {
    abrir(undefined, () => ({
      status: 409,
      cuerpo: { error: "Conflict", mensaje: "Ya existe un cliente con el teléfono 5512345678", clienteId: "existente-1" },
    }));
    const usuario = u();
    await llenarObligatorios(usuario);
    await usuario.click(screen.getByRole("button", { name: "Registrar" }));

    const aviso = await screen.findByRole("alert");
    expect(aviso).toHaveTextContent("Ya hay un cliente con ese teléfono.");
    expect(within(aviso).getByRole("link", { name: "Ver su ficha" })).toHaveAttribute("href", "/clientes/existente-1");
    expect(campo("Nombre(s)")).toHaveValue("Ana");
  });

  it("11. error de red → mensaje genérico y conserva lo capturado", async () => {
    abrir(undefined, () => "red");
    const usuario = u();
    await llenarObligatorios(usuario);
    await usuario.click(screen.getByRole("button", { name: "Registrar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No pudimos registrar al cliente. Revisa tu conexión e inténtalo de nuevo.",
    );
    expect(campo("Teléfono")).toHaveValue("(55) 1234-5678");
  });

  it("12. Cancelar regresa a la lista sin POST", async () => {
    const { posts } = abrir();
    const usuario = u();
    await llenarObligatorios(usuario);
    await usuario.click(screen.getByRole("link", { name: "Cancelar" }));

    expect(ruta()).toBe("/clientes");
    expect(posts()).toHaveLength(0);
  });
});

describe("armarCuerpo", () => {
  it("13. limpia espacios, quita vacíos y omite el contacto si está vacío", () => {
    expect(armarCuerpo({ ...CAMPOS_VACIOS, nombres: " Ana ", apellidos: "López ", telefono: " 5512345678", email: "   " })).toEqual({
      nombres: "Ana",
      apellidos: "López",
      telefono: "5512345678",
    });
  });

  it("13b. manda solo las partes del contacto que tienen texto", () => {
    const cuerpo = armarCuerpo({ ...CAMPOS_VACIOS, nombres: "A", apellidos: "B", telefono: "1", contactoParentesco: " Mamá " });
    expect(cuerpo.contactoEmergencia).toEqual({ parentesco: "Mamá" });
  });
});
