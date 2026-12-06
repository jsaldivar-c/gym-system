// Tests de la spec 0016 (docs/specs/0016-web-anular-pago.md): anular un pago desde la ficha.
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { ClienteConEstado, Membresia, Pago } from "../src/clientes/tipos";
import type { Rol } from "../src/sesion/sesion-context";
import { crearAuthFalso, crearFetchApi, montar, perfil, type Respuesta } from "./helpers";

const ID = "7c1e0000-0000-4000-8000-000000000001";

const cliente: ClienteConEstado = {
  id: ID,
  numero: 42,
  nombres: "Ana",
  apellidos: "López García",
  telefono: "5512345678",
  email: null,
  fechaNacimiento: null,
  fechaInscripcion: "2026-01-10",
  contactoEmergencia: null,
  notas: null,
  estado: { estado: "ACTIVO", diasRestantes: 20, fechaFin: "2026-12-20", membresiaId: "m1" },
};

const pago = (extra: Partial<Pago> = {}): Pago => ({
  id: "pago1",
  monto: "500.00",
  metodo: "EFECTIVO",
  folio: null,
  estado: "VALIDO",
  fechaPago: "2026-11-21T01:30:00.000Z",
  registradoPor: { id: "u1", nombre: "Ana López" },
  anulacion: null,
  ...extra,
});

const membresia = (pagos: Pago[], cuenta = true): Membresia => ({
  id: "m1",
  plan: { id: "p1", nombre: "Mensual" },
  fechaInicio: "2026-11-21",
  fechaFin: "2026-12-20",
  precioAcordado: "500.00",
  canceladaEn: null,
  cuenta,
  pagos,
});

const ANULADO = pago({
  estado: "ANULADO",
  anulacion: { anuladoEn: "2026-11-29T20:00:00.000Z", anuladoPor: { id: "u2", nombre: "Dueño" }, motivo: "Cobro duplicado" },
});

const ok = (cuerpo: unknown): Respuesta => ({ status: 200, cuerpo });

function abrir({
  rol = "DUENO" as Rol,
  pagos = [pago()],
  anular = (): Respuesta | Promise<Respuesta> => ok(membresia([ANULADO], false)),
} = {}) {
  const fetch = crearFetchApi((url, init) => {
    if (init?.method === "POST" && url.pathname === "/pagos/pago1/anulacion") return anular();
    if (url.pathname === `/clientes/${ID}`) return ok(cliente);
    if (url.pathname === `/clientes/${ID}/membresias`) return ok({ estado: cliente.estado, data: [membresia(pagos)] });
    return { status: 404, cuerpo: { error: "Not Found" } };
  }, perfil(rol));
  const montaje = montar({ ruta: `/clientes/${ID}`, auth: crearAuthFalso({ sesion: true }), fetch });
  const posts = () => fetch.mock.calls.filter(([, init]) => init?.method === "POST").map(([, init]) => JSON.parse(String(init?.body)));
  const pedidas = (ruta: string) => fetch.mock.calls.filter(([u, init]) => (init?.method ?? "GET") === "GET" && new URL(String(u)).pathname === ruta).length;
  return { ...montaje, posts, pedidas };
}

const u = () => userEvent.setup();
const fichaLista = () => screen.findByRole("heading", { name: "Membresías" });
const botonAnular = () => screen.findByRole("button", { name: "Anular pago de $500.00" });

async function abrirFormulario(usuario: ReturnType<typeof u>) {
  await usuario.click(await botonAnular());
  return screen.getByRole("textbox", { name: "Motivo" });
}

describe("anular pago", () => {
  it("1. RECEPCION no ve «Anular»", async () => {
    abrir({ rol: "RECEPCION" });
    await fichaLista();
    expect(screen.queryByRole("button", { name: /Anular/ })).not.toBeInTheDocument();
  });

  it.each(["DUENO", "ADMIN"] as const)("2. %s ve «Anular» en los pagos válidos, no en los anulados", async (rol) => {
    abrir({ rol, pagos: [pago(), { ...ANULADO, id: "pago2" }] });
    await fichaLista();
    expect(await screen.findAllByRole("button", { name: /^Anular pago de/ })).toHaveLength(1);
  });

  it("3. motivo vacío → «Escribe el motivo» y ningún POST; el foco va al motivo", async () => {
    const { posts } = abrir();
    const usuario = u();
    const motivo = await abrirFormulario(usuario);
    expect(motivo).toHaveFocus();
    await usuario.type(motivo, "   ");
    await usuario.click(screen.getByRole("button", { name: "Anular pago" }));
    expect(await screen.findByText("Escribe el motivo")).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it("4 y 5. anula: manda el motivo limpio, tacha el pago y vuelve a pedir lo que depende", async () => {
    const { posts, pedidas } = abrir();
    await fichaLista();
    const fichaAntes = pedidas(`/clientes/${ID}`);
    const usuario = u();
    await usuario.type(await abrirFormulario(usuario), "  Cobro duplicado ");
    await usuario.click(screen.getByRole("button", { name: "Anular pago" }));

    expect(await screen.findByText("Pago anulado.")).toBeInTheDocument();
    expect(posts()).toEqual([{ motivo: "Cobro duplicado" }]);
    expect(screen.getByText("Anulado: Cobro duplicado")).toBeInTheDocument();
    expect(screen.getByText("No cuenta")).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Anular pago" })).not.toBeInTheDocument();
    await waitFor(() => expect(pedidas(`/clientes/${ID}`)).toBeGreaterThan(fichaAntes));
  });

  it("6. 409 → «ya estaba anulado» y vuelve a pedir el historial", async () => {
    const { pedidas } = abrir({ anular: () => ({ status: 409, cuerpo: { error: "Conflict", mensaje: "El pago ya está anulado" } }) });
    await fichaLista();
    const antes = pedidas(`/clientes/${ID}/membresias`);
    const usuario = u();
    await usuario.type(await abrirFormulario(usuario), "Duplicado");
    await usuario.click(screen.getByRole("button", { name: "Anular pago" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Este pago ya estaba anulado.");
    await waitFor(() => expect(pedidas(`/clientes/${ID}/membresias`)).toBeGreaterThan(antes));
  });

  it("7. error de red → mensaje genérico; conserva el motivo", async () => {
    abrir({ anular: () => "red" });
    const usuario = u();
    const motivo = await abrirFormulario(usuario);
    await usuario.type(motivo, "Duplicado");
    await usuario.click(screen.getByRole("button", { name: "Anular pago" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos anular el pago.");
    expect(motivo).toHaveValue("Duplicado");
  });

  it("8. Cancelar cierra el formulario sin POST", async () => {
    const { posts } = abrir();
    const usuario = u();
    await abrirFormulario(usuario);
    await usuario.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("textbox", { name: "Motivo" })).not.toBeInTheDocument();
    expect(await botonAnular()).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it("9. doble clic → un solo POST", async () => {
    let terminar!: () => void;
    const { posts } = abrir({ anular: () => new Promise<Respuesta>((ok_) => (terminar = () => ok_(ok(membresia([ANULADO], false))))) });
    const usuario = u();
    await usuario.type(await abrirFormulario(usuario), "Duplicado");
    await usuario.click(screen.getByRole("button", { name: "Anular pago" }));
    const enviando = await screen.findByRole("button", { name: "Anulando…" });
    expect(enviando).toBeDisabled();
    await usuario.click(enviando);
    terminar();
    expect(await screen.findByText("Pago anulado.")).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
  });
});
