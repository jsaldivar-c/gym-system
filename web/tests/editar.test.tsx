// Tests de la spec 0015 (docs/specs/0015-web-editar-cliente.md): editar los datos de un cliente.
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { armarCambios, camposDe, type CamposEdicion } from "../src/clientes/edicion";
import type { ClienteConEstado } from "../src/clientes/tipos";
import { crearAuthFalso, crearFetchApi, montar, type Respuesta } from "./helpers";

const ID = "7c1e0000-0000-4000-8000-000000000009";
const OTRO = "7c1e0000-0000-4000-8000-000000000010";

const cliente: ClienteConEstado = {
  id: ID,
  numero: 42,
  nombres: "Ana",
  apellidos: "López García",
  telefono: "5512345678",
  email: "ana@correo.test",
  fechaNacimiento: null,
  fechaInscripcion: "2026-11-01",
  contactoEmergencia: { nombre: "Luis", telefono: "5587654321", parentesco: "Hermano" },
  notas: null,
  estado: { estado: "SIN_MEMBRESIA", diasRestantes: null, fechaFin: null, membresiaId: null },
};

const ok = (cuerpo: unknown): Respuesta => ({ status: 200, cuerpo });

/** Monta la app con sesión. `guardar` decide qué responde el PATCH. */
function abrir(
  ruta = `/clientes/${ID}/editar`,
  { datos = cliente as ClienteConEstado | null, guardar = (cuerpo: unknown): Respuesta | Promise<Respuesta> => ok({ ...cliente, ...(cuerpo as object) }) } = {},
) {
  const fetch = crearFetchApi((url, init) => {
    if (init?.method === "PATCH" && url.pathname === `/clientes/${ID}`) return guardar(JSON.parse(String(init.body)));
    if (url.pathname === `/clientes/${ID}`) return datos ? ok(datos) : { status: 404, cuerpo: { error: "Not Found" } };
    if (url.pathname === `/clientes/${ID}/membresias`) return ok({ estado: cliente.estado, data: [] });
    return { status: 404, cuerpo: { error: "Not Found" } };
  });
  const montaje = montar({ ruta, auth: crearAuthFalso({ sesion: true }), fetch });
  const patches = () => fetch.mock.calls.filter(([, init]) => init?.method === "PATCH").map(([, init]) => JSON.parse(String(init?.body)));
  const pedidasDeFicha = () => fetch.mock.calls.filter(([, init]) => (init?.method ?? "GET") === "GET").filter(([u]) => new URL(String(u)).pathname === `/clientes/${ID}`).length;
  return { ...montaje, patches, pedidasDeFicha };
}

const ruta = () => screen.getByTestId("ruta").textContent;
const u = () => userEvent.setup();
const campo = (nombre: string | RegExp) => screen.getByRole("textbox", { name: nombre });
const formularioListo = () => screen.findByRole("heading", { name: "Editar datos" });
const guardar = (usuario: ReturnType<typeof u>) => usuario.click(screen.getByRole("button", { name: "Guardar" }));

describe("editar cliente", () => {
  it("1. la ficha tiene «Editar datos» y lleva a /clientes/:id/editar", async () => {
    abrir(`/clientes/${ID}`);
    await u().click(await screen.findByRole("link", { name: "Editar datos" }));
    expect(ruta()).toBe(`/clientes/${ID}/editar`);
    expect(await formularioListo()).toBeInTheDocument();
  });

  it("2. abre con los datos actuales y «Más datos» abierto porque tiene opcionales", async () => {
    abrir();
    await formularioListo();
    expect(campo("Nombre(s)")).toHaveValue("Ana");
    expect(campo("Teléfono")).toHaveValue("5512345678");
    expect(campo("Email")).toHaveValue("ana@correo.test");
    expect(campo("Parentesco")).toHaveValue("Hermano");
    expect(screen.getByLabelText("Fecha de inscripción")).toHaveValue("2026-11-01");
    expect(screen.getByText("Más datos (opcional)").closest("details")).toHaveAttribute("open");
  });

  it("2b. sin opcionales, «Más datos» empieza plegado", async () => {
    abrir(undefined, { datos: { ...cliente, email: null, contactoEmergencia: null } });
    await formularioListo();
    expect(screen.getByText("Más datos (opcional)").closest("details")).not.toHaveAttribute("open");
  });

  it("3. guardar sin cambios no manda nada y regresa a la ficha", async () => {
    const { patches } = abrir();
    await formularioListo();
    await guardar(u());
    await waitFor(() => expect(ruta()).toBe(`/clientes/${ID}`));
    expect(patches()).toHaveLength(0);
  });

  it("4. cambiar solo el teléfono manda solo el teléfono", async () => {
    const { patches } = abrir();
    await formularioListo();
    const usuario = u();
    await usuario.clear(campo("Teléfono"));
    await usuario.type(campo("Teléfono"), " 55 9999 0000 ");
    await guardar(usuario);
    await waitFor(() => expect(patches()).toEqual([{ telefono: "55 9999 0000" }]));
  });

  it("5. vaciar el email lo borra (null)", async () => {
    const { patches } = abrir();
    await formularioListo();
    const usuario = u();
    await usuario.clear(campo("Email"));
    await guardar(usuario);
    await waitFor(() => expect(patches()).toEqual([{ email: null }]));
  });

  it("6. cambiar el parentesco manda el contacto completo", async () => {
    const { patches } = abrir();
    await formularioListo();
    const usuario = u();
    await usuario.clear(campo("Parentesco"));
    await usuario.type(campo("Parentesco"), "Papá");
    await guardar(usuario);
    await waitFor(() => expect(patches()).toEqual([{ contactoEmergencia: { nombre: "Luis", parentesco: "Papá", telefono: "5587654321" } }]));
  });

  it("7. vaciar un obligatorio → mensaje junto al campo y ningún PATCH", async () => {
    const { patches } = abrir();
    await formularioListo();
    const usuario = u();
    await usuario.clear(campo("Apellidos"));
    await guardar(usuario);
    expect(await screen.findByText("Escribe los apellidos")).toBeInTheDocument();
    expect(patches()).toHaveLength(0);
  });

  it("8. éxito → regresa a la ficha, avisa y vuelve a pedir el cliente", async () => {
    const { pedidasDeFicha } = abrir();
    await formularioListo();
    const antes = pedidasDeFicha();
    const usuario = u();
    await usuario.clear(campo("Email"));
    await usuario.type(campo("Email"), "ana@nuevo.test");
    await guardar(usuario);

    expect(await screen.findByText("Datos actualizados.")).toBeInTheDocument();
    expect(ruta()).toBe(`/clientes/${ID}`);
    expect(pedidasDeFicha()).toBeGreaterThan(antes);
  });

  it("9. 409 → aviso con enlace a la otra ficha; conserva lo capturado", async () => {
    abrir(undefined, { guardar: () => ({ status: 409, cuerpo: { error: "Conflict", mensaje: "…", clienteId: OTRO } }) });
    await formularioListo();
    const usuario = u();
    await usuario.clear(campo("Teléfono"));
    await usuario.type(campo("Teléfono"), "5500000000");
    await guardar(usuario);

    expect(await screen.findByRole("alert")).toHaveTextContent("Ya hay otro cliente con ese teléfono.");
    expect(screen.getByRole("link", { name: "Ver su ficha" })).toHaveAttribute("href", `/clientes/${OTRO}`);
    expect(campo("Teléfono")).toHaveValue("5500000000");
  });

  it("10. 400 en email → el mensaje junto a Email", async () => {
    abrir(undefined, { guardar: () => ({ status: 400, cuerpo: { error: "Bad Request", detalles: [{ campo: "email", mensaje: "Email inválido" }] } }) });
    await formularioListo();
    const usuario = u();
    await usuario.type(campo("Email"), "x");
    await guardar(usuario);
    expect(await screen.findByText("Email inválido")).toBeInTheDocument();
  });

  it("11. error de red → mensaje genérico; conserva lo capturado", async () => {
    abrir(undefined, { guardar: () => "red" });
    await formularioListo();
    const usuario = u();
    await usuario.type(campo(/^Notas/), "Prefiere las mañanas");
    await guardar(usuario);
    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos guardar los cambios.");
    expect(campo(/^Notas/)).toHaveValue("Prefiere las mañanas");
  });

  it("12. Cancelar regresa a la ficha sin PATCH", async () => {
    const { patches } = abrir();
    await formularioListo();
    await u().click(screen.getByRole("link", { name: "Cancelar" }));
    expect(ruta()).toBe(`/clientes/${ID}`);
    expect(patches()).toHaveLength(0);
  });

  it("13. cliente que no existe → «Este cliente no existe»", async () => {
    abrir(undefined, { datos: null });
    expect(await screen.findByRole("heading", { name: "Este cliente no existe" })).toBeInTheDocument();
  });
});

describe("armarCambios (función pura)", () => {
  const base: CamposEdicion = camposDe(cliente);
  const con = (cambios: Partial<CamposEdicion>) => armarCambios(base, { ...base, ...cambios });

  it("14. sin cambios → {}; los espacios de más no cuentan como cambio", () => {
    expect(con({})).toEqual({});
    expect(con({ nombres: "  Ana " })).toEqual({});
  });

  it("14. un obligatorio u opcional cambiado va limpio; un opcional vaciado va como null", () => {
    expect(con({ apellidos: " Ruiz " })).toEqual({ apellidos: "Ruiz" });
    expect(con({ notas: "Turno tarde" })).toEqual({ notas: "Turno tarde" });
    expect(con({ email: "  " })).toEqual({ email: null });
    expect(con({ fechaInscripcion: "2026-10-15" })).toEqual({ fechaInscripcion: "2026-10-15" });
  });

  it("14. el contacto va completo; con los tres vacíos, contactoEmergencia: null", () => {
    expect(con({ contactoTelefono: "" })).toEqual({ contactoEmergencia: { nombre: "Luis", parentesco: "Hermano", telefono: null } });
    expect(con({ contactoNombre: "", contactoParentesco: "", contactoTelefono: "" })).toEqual({ contactoEmergencia: null });
  });

  it("camposDe convierte los null en campos vacíos", () => {
    expect(camposDe({ ...cliente, contactoEmergencia: null })).toMatchObject({ fechaNacimiento: "", notas: "", contactoNombre: "", contactoTelefono: "" });
  });
});
