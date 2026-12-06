// Tests de la spec 0011 (docs/specs/0011-web-ficha-cobro.md): ficha del cliente y cobro.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { ClienteConEstado, EstadoCliente, Membresia, Plan } from "../src/clientes/tipos";
import { crearAuthFalso, crearFetchApi, montar, type Respuesta } from "./helpers";

const ID = "7c1e0000-0000-4000-8000-000000000001";

const cliente = (estado: Partial<EstadoCliente> = {}, extra: Partial<ClienteConEstado> = {}): ClienteConEstado => ({
  id: ID,
  numero: 42,
  nombres: "Ana",
  apellidos: "López García",
  telefono: "5512345678",
  email: "ana@mail.com",
  fechaNacimiento: "1990-05-14",
  fechaInscripcion: "2026-01-10",
  contactoEmergencia: { nombre: "Luis López", telefono: "5587654321", parentesco: "Hermano" },
  notas: null,
  estado: { estado: "VENCIDO", diasRestantes: -8, fechaFin: "2026-11-20", membresiaId: "m1", ...estado },
  ...extra,
});

const membresia = (extra: Partial<Membresia> = {}): Membresia => ({
  id: "m1",
  plan: { id: "p1", nombre: "Mensual" },
  fechaInicio: "2026-10-21",
  fechaFin: "2026-11-20",
  precioAcordado: "500.00",
  canceladaEn: null,
  cuenta: true,
  pagos: [
    {
      id: "pago1",
      monto: "500.00",
      metodo: "EFECTIVO",
      folio: "A-12",
      estado: "VALIDO",
      fechaPago: "2026-10-22T01:30:00.000Z", // 21 de octubre, 7:30 p. m. en CDMX
      registradoPor: { id: "u1", nombre: "Ana López" },
      anulacion: null,
    },
  ],
  ...extra,
});

const plan = (id: string, nombre: string, precio: string, duracionMeses: number, activo = true): Plan => ({
  id,
  nombre,
  precio,
  duracionMeses,
  activo,
});
const MENSUAL = plan("p1", "Mensual", "500.00", 1);
const ANUAL = plan("p2", "Anual", "5000.00", 12);

const ok = (cuerpo: unknown): Respuesta => ({ status: 200, cuerpo });

interface Escenario {
  ficha?: Respuesta;
  historial?: Membresia[] | Respuesta;
  planes?: Plan[];
  cobrar?: (cuerpo: unknown) => Respuesta | Promise<Respuesta>;
}

/** Monta la app con sesión y una API falsa que responde según el escenario. */
function abrir(ruta = `/clientes/${ID}`, { ficha = ok(cliente()), historial = [membresia()], planes = [MENSUAL, ANUAL], cobrar }: Escenario = {}) {
  const fetch = crearFetchApi((url, init) => {
    const metodo = init?.method ?? "GET";
    if (metodo === "POST" && url.pathname === `/clientes/${ID}/membresias`) {
      return cobrar ? cobrar(JSON.parse(String(init?.body))) : { status: 201, cuerpo: membresia() };
    }
    if (url.pathname === `/clientes/${ID}`) return ficha;
    if (url.pathname === `/clientes/${ID}/membresias`) {
      return Array.isArray(historial) ? ok({ estado: cliente().estado, data: historial }) : historial;
    }
    if (url.pathname === "/planes") return ok({ data: planes });
    if (url.pathname === "/clientes") return ok({ data: [], meta: { pagina: 1, porPagina: 20, total: 0 } });
    return { status: 404, cuerpo: { error: "Not Found" } };
  });
  const montaje = montar({ ruta, auth: crearAuthFalso({ sesion: true }), fetch });
  /** Cuántas veces se pidió cada ruta con cada método: "GET /clientes/…". */
  const llamadas = () =>
    fetch.mock.calls.map(([u, init]) => `${init?.method ?? "GET"} ${new URL(String(u)).pathname}`);
  const posts = () => fetch.mock.calls.filter(([, init]) => init?.method === "POST").map(([, init]) => JSON.parse(String(init?.body)));
  return { ...montaje, fetch, llamadas, posts };
}

const ruta = () => screen.getByTestId("ruta").textContent;
const u = () => userEvent.setup();
const sinEspacios = (s: string | null) => s?.replace(/\s+/g, " ");

describe("ficha del cliente", () => {
  it("1. muestra nombre, badge, teléfono, datos e historial", async () => {
    abrir();

    expect(await screen.findByRole("heading", { name: "Ana López García #42" })).toBeInTheDocument();
    expect(screen.getByText("Vencido")).toBeInTheDocument();
    expect(screen.getByText("Venció hace 8 días")).toBeInTheDocument();
    expect(screen.getByText("(55) 1234-5678")).toBeInTheDocument();
    expect(screen.getByText("ana@mail.com")).toBeInTheDocument();
    expect(screen.getByText("14 may 1990")).toBeInTheDocument();
    expect(screen.getByText("Luis López (Hermano) (55) 8765-4321")).toBeInTheDocument();
  });

  it("2. un dato vacío dice «Sin registrar»", async () => {
    abrir();
    const notas = (await screen.findByText("Notas")).nextElementSibling;
    expect(notas).toHaveTextContent("Sin registrar");
  });

  it("3. historial: plan, periodo, pago, quién cobró; «No cuenta» y «Anulado: motivo»", async () => {
    const anulada = membresia({
      id: "m0",
      fechaInicio: "2026-09-21",
      fechaFin: "2026-10-20",
      cuenta: false,
      pagos: [
        {
          ...membresia().pagos[0]!,
          id: "pago0",
          estado: "ANULADO",
          anulacion: { anuladoEn: "2026-09-22T00:00:00Z", anuladoPor: { id: "u2", nombre: "Carlos" }, motivo: "Se cobró dos veces" },
        },
      ],
    });
    abrir(undefined, { historial: [membresia(), anulada] });

    // <section aria-labelledby> es una "region" con el nombre de su título
    const seccion = await screen.findByRole("region", { name: "Membresías" });
    const [vigente, vieja] = seccion.querySelectorAll("ol > li");
    expect(sinEspacios(vigente!.textContent)).toContain("Mensual · 21 oct 2026 – 20 nov 2026");
    expect(sinEspacios(vigente!.textContent)).toContain("$500.00 Efectivo · folio A-12 · 21 oct 2026, 7:30 p.m. · cobró Ana López");
    expect(vieja).toHaveTextContent("No cuenta");
    expect(vieja).toHaveTextContent("Anulado: Se cobró dos veces");
  });

  it("4. sin membresías: mensaje y el botón dice Cobrar", async () => {
    abrir(undefined, { ficha: ok(cliente({ estado: "SIN_MEMBRESIA", diasRestantes: null, fechaFin: null })), historial: [] });
    expect(await screen.findByText("Todavía no tiene membresías.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cobrar" })).toHaveAttribute("href", `/clientes/${ID}/cobrar`);
  });

  it("5. con membresías, el botón dice Renovar", async () => {
    abrir();
    expect(await screen.findByRole("link", { name: "Renovar" })).toHaveAttribute("href", `/clientes/${ID}/cobrar`);
  });

  it("6. WhatsApp: 52 + teléfono y el mensaje según el estado; se abre en otra pestaña", async () => {
    abrir();
    const enlace = await screen.findByRole("link", { name: "WhatsApp" });
    const url = new URL(enlace.getAttribute("href")!);
    expect(url.origin + url.pathname).toBe("https://wa.me/525512345678");
    expect(sinEspacios(url.searchParams.get("text"))).toBe(
      "Hola Ana, te escribimos de Gym Centro. Tu membresía venció el 20 de noviembre. ¿Quieres renovarla?",
    );
    expect(enlace).toHaveAttribute("target", "_blank");
    expect(enlace).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("7. cliente 404 → «Este cliente no existe»", async () => {
    abrir(undefined, { ficha: { status: 404, cuerpo: { error: "Not Found" } }, historial: { status: 404, cuerpo: { error: "Not Found" } } });
    expect(await screen.findByRole("heading", { name: "Este cliente no existe" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir a Clientes" })).toHaveAttribute("href", "/clientes");
  });

  it("8. error de red → Reintentar vuelve a pedir", async () => {
    let falla = true;
    const fetch = crearFetchApi((url) => {
      if (falla) return "red";
      if (url.pathname.endsWith("/membresias")) return ok({ estado: cliente().estado, data: [] });
      return ok(cliente());
    });
    montar({ ruta: `/clientes/${ID}`, auth: crearAuthFalso({ sesion: true }), fetch });

    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos cargar la ficha.");
    falla = false;
    await u().click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("heading", { name: "Ana López García #42" })).toBeInTheDocument();
  });
});

describe("cobro", () => {
  it("9. muestra los planes activos con Efectivo elegido; sin plan elegido no se puede confirmar", async () => {
    abrir(`/clientes/${ID}/cobrar`, { planes: [MENSUAL, ANUAL, plan("p3", "Viejo", "300.00", 1, false)] });

    const grupo = within(await screen.findByRole("group", { name: "Plan" }));
    expect(grupo.getAllByRole("radio").map((r) => sinEspacios(r.closest("label")!.textContent))).toEqual([
      "Mensual · 1 mes · $500.00",
      "Anual · 12 meses · $5,000.00",
    ]);
    expect(screen.getByRole("radio", { name: "Efectivo" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Confirmar cobro" })).toBeDisabled();
    // Mientras se cobra no se ofrecen Renovar ni WhatsApp
    expect(screen.queryByRole("link", { name: "Renovar" })).not.toBeInTheDocument();
  });

  it("9b. con un solo plan activo, ya viene elegido", async () => {
    abrir(`/clientes/${ID}/cobrar`, { planes: [MENSUAL] });
    expect(await screen.findByRole("radio", { name: /Mensual/ })).toBeChecked();
    expect(screen.getByRole("button", { name: "Confirmar cobro" })).toBeEnabled();
  });

  it("10 y 11. confirmar: POST sin fechaInicio, regresa a la ficha, confirma y refresca ficha, historial y lista", async () => {
    const { posts, llamadas } = abrir(`/clientes/${ID}/cobrar`, {
      cobrar: () => ({ status: 201, cuerpo: membresia({ id: "nueva", fechaInicio: "2026-11-28", fechaFin: "2026-12-27", plan: { id: "p2", nombre: "Anual" } }) }),
    });
    const usuario = u();

    await usuario.click(await screen.findByRole("radio", { name: /Anual/ }));
    await usuario.click(screen.getByRole("radio", { name: "Transferencia" }));
    await usuario.type(screen.getByRole("textbox", { name: /Folio/ }), "  SPEI-991 ");
    const antes = llamadas().length;
    await usuario.click(screen.getByRole("button", { name: "Confirmar cobro" }));

    expect(await screen.findByText(/Cobro registrado/)).toHaveTextContent("Cobro registrado: Anual del 28 nov 2026 al 27 dic 2026.");
    expect(posts()).toEqual([{ planId: "p2", metodo: "TRANSFERENCIA", folio: "SPEI-991" }]);
    expect(ruta()).toBe(`/clientes/${ID}`);
    // Se volvieron a pedir la ficha y el historial (invalidateQueries)
    const despues = llamadas().slice(antes);
    expect(despues).toContain(`GET /clientes/${ID}`);
    expect(despues).toContain(`GET /clientes/${ID}/membresias`);
  });

  it("11b. el cobro invalida TODAS las páginas de la lista en caché", async () => {
    const { queryClient } = abrir(`/clientes/${ID}/cobrar`, { planes: [MENSUAL] });
    queryClient.setQueryData(["clientes", { buscar: "", estado: "VENCIDO", pagina: 2 }], { data: [], meta: { pagina: 2, porPagina: 20, total: 0 } });

    await u().click(await screen.findByRole("button", { name: "Confirmar cobro" }));
    await screen.findByText(/Cobro registrado/);
    expect(queryClient.getQueryState(["clientes", { buscar: "", estado: "VENCIDO", pagina: 2 }])?.isInvalidated).toBe(true);
  });

  it("11c. después de cobrar, el formulario se cierra", async () => {
    abrir(`/clientes/${ID}/cobrar`, { planes: [MENSUAL] });
    await u().click(await screen.findByRole("button", { name: "Confirmar cobro" }));
    await screen.findByText(/Cobro registrado/);
    expect(screen.queryByRole("group", { name: "Plan" })).not.toBeInTheDocument();
  });

  it("12. doble clic → un solo POST; el botón dice «Cobrando…»", async () => {
    let responder!: (r: Respuesta) => void;
    const { posts } = abrir(`/clientes/${ID}/cobrar`, {
      planes: [MENSUAL],
      cobrar: () => new Promise<Respuesta>((r) => (responder = r)),
    });
    const boton = await screen.findByRole("button", { name: "Confirmar cobro" });
    const usuario = u();

    await usuario.dblClick(boton);
    expect(await screen.findByRole("button", { name: "Cobrando…" })).toBeDisabled();
    responder({ status: 201, cuerpo: membresia() });
    await screen.findByText(/Cobro registrado/);
    expect(posts()).toHaveLength(1);
  });

  it("13. 409 → el mensaje de la API y el formulario se conserva", async () => {
    abrir(`/clientes/${ID}/cobrar`, {
      cobrar: () => ({ status: 409, cuerpo: { error: "Conflict", mensaje: "Se encima con la membresía del 2026-11-01 al 2026-11-30" } }),
    });
    const usuario = u();
    await usuario.click(await screen.findByRole("radio", { name: /Anual/ }));
    await usuario.click(screen.getByRole("button", { name: "Confirmar cobro" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Se encima con la membresía del 2026-11-01 al 2026-11-30");
    expect(screen.getByRole("radio", { name: /Anual/ })).toBeChecked();
    expect(screen.getByRole("button", { name: "Confirmar cobro" })).toBeEnabled();
  });

  it("14. 400 en planId → el mensaje junto a Plan", async () => {
    abrir(`/clientes/${ID}/cobrar`, {
      planes: [MENSUAL],
      cobrar: () => ({ status: 400, cuerpo: { error: "Bad Request", detalles: [{ campo: "planId", mensaje: "El plan no está activo" }] } }),
    });
    await u().click(await screen.findByRole("button", { name: "Confirmar cobro" }));

    const grupo = within(screen.getByRole("group", { name: "Plan" }));
    expect(await grupo.findByRole("alert")).toHaveTextContent("El plan no está activo");
  });

  it("15. error de red → mensaje genérico y conserva lo capturado", async () => {
    abrir(`/clientes/${ID}/cobrar`, { planes: [MENSUAL], cobrar: () => "red" });
    const usuario = u();
    await usuario.type(await screen.findByRole("textbox", { name: /Folio/ }), "A-99");
    await usuario.click(screen.getByRole("button", { name: "Confirmar cobro" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos registrar el cobro. Revisa tu conexión e inténtalo de nuevo.");
    expect(screen.getByRole("textbox", { name: /Folio/ })).toHaveValue("A-99");
  });

  it("16. sin planes activos → aviso y sin botón de confirmar", async () => {
    abrir(`/clientes/${ID}/cobrar`, { planes: [plan("p3", "Viejo", "300.00", 1, false)] });
    expect(await screen.findByRole("alert")).toHaveTextContent("No hay planes activos. Pide al dueño que cree uno.");
    expect(screen.queryByRole("button", { name: "Confirmar cobro" })).not.toBeInTheDocument();
  });

  it("17. Cancelar regresa a la ficha sin cobrar", async () => {
    const { posts } = abrir(`/clientes/${ID}/cobrar`);
    await u().click(await screen.findByRole("link", { name: "Cancelar" }));

    await waitFor(() => expect(ruta()).toBe(`/clientes/${ID}`));
    expect(screen.getByRole("link", { name: "Renovar" })).toBeInTheDocument();
    expect(posts()).toEqual([]);
  });

  it("desde la ficha, Renovar abre el formulario", async () => {
    abrir();
    await u().click(await screen.findByRole("link", { name: "Renovar" }));
    expect(await screen.findByRole("heading", { name: "Cobrar membresía" })).toBeInTheDocument();
    expect(ruta()).toBe(`/clientes/${ID}/cobrar`);
  });
});
