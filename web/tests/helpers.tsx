// Utilidades de los tests: un AuthClient falso, un fetch falso y una forma de montar la app
// en cualquier ruta. Así los tests no dependen de Supabase ni de la API.
import { QueryClient } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { vi } from "vitest";
import { crearApiClient } from "../src/api/api-client";
import type { AuthClient, ResultadoDefinir, ResultadoEntrar, ResultadoRecuperar } from "../src/auth/auth-client";
import { App } from "../src/App";
import type { Perfil, Rol } from "../src/sesion/sesion-context";

export const TOKEN = "token-de-prueba";

export const perfil = (rol: Rol = "RECEPCION"): Perfil => ({
  id: "6f1c0000-0000-4000-8000-000000000001",
  nombre: "Ana López",
  rol,
  gimnasio: { id: "9b2e4c1a-0000-4000-8000-000000000001", nombre: "Gym Centro" },
});

/** Un AuthClient en memoria. `entrar` responde lo que digas y, si es ok, "inicia" la sesión. */
export function crearAuthFalso({
  sesion = false,
  alEntrar = { ok: true } as ResultadoEntrar,
  alRecuperar = { ok: true } as ResultadoRecuperar,
  alDefinir = { ok: true } as ResultadoDefinir,
  enlaceFallido = false,
} = {}) {
  let haySesion = sesion;
  const oyentes = new Set<(hay: boolean) => void>();
  const avisar = () => oyentes.forEach((o) => o(haySesion));

  const auth = {
    obtenerToken: vi.fn(async () => (haySesion ? TOKEN : null)),
    alCambiar: vi.fn((callback: (hay: boolean) => void) => {
      oyentes.add(callback);
      callback(haySesion);
      return () => oyentes.delete(callback);
    }),
    entrar: vi.fn(async (_correo: string, _contrasena: string) => {
      if (alEntrar.ok) {
        haySesion = true;
        avisar();
      }
      return alEntrar;
    }),
    salir: vi.fn(async () => {
      haySesion = false;
      avisar();
    }),
    pedirRecuperacion: vi.fn(async (_correo: string) => alRecuperar),
    definirContrasena: vi.fn(async (_nueva: string) => alDefinir),
    enlaceFallido: vi.fn(() => enlaceFallido),
  } satisfies AuthClient;

  return auth;
}

export type Respuesta = { status: number; cuerpo?: unknown } | "red";

/** Un fetch falso: cada llamada a /me consume la siguiente respuesta de la lista (la última se repite). */
export function crearFetchFalso(...respuestas: Respuesta[]) {
  let i = 0;
  return vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => {
    const r = respuestas[Math.min(i++, respuestas.length - 1)]!;
    if (r === "red") throw new TypeError("Failed to fetch");
    return new Response(JSON.stringify(r.cuerpo ?? null), { status: r.status, headers: { "Content-Type": "application/json" } });
  });
}

/**
 * Un fetch falso que responde según la ruta: /me con el perfil y el resto con `responder(url)`.
 * Así un test de una página no tiene que preocuparse por la sesión.
 */
export function crearFetchApi(responder: (url: URL, init?: RequestInit) => Respuesta | Promise<Respuesta>, perfilMe = perfil()) {
  return vi.fn(async (entrada: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(entrada));
    const r = url.pathname === "/me" ? { status: 200, cuerpo: perfilMe } : await responder(url, init);
    if (r === "red") throw new TypeError("Failed to fetch");
    // Un 204 no lleva cuerpo (Response lanza un error si se le pone uno), como el DELETE real.
    if (r.status === 204) return new Response(null, { status: 204 });
    return new Response(JSON.stringify(r.cuerpo ?? null), { status: r.status, headers: { "Content-Type": "application/json" } });
  });
}

/** Muestra la ruta actual (con su ?query) para poder comprobar redirecciones y filtros. */
function RutaActual() {
  const { pathname, search } = useLocation();
  return (
    <span data-testid="ruta" hidden>
      {pathname + search}
    </span>
  );
}

export function montar({
  ruta = "/",
  auth = crearAuthFalso(),
  fetch = crearFetchFalso({ status: 200, cuerpo: perfil() }),
}: { ruta?: string; auth?: ReturnType<typeof crearAuthFalso>; fetch?: ReturnType<typeof crearFetchFalso> } = {}) {
  const api = crearApiClient({ baseUrl: "http://api.test", obtenerToken: auth.obtenerToken, fetch });
  // Sin reintentos: en los tests un error debe verse de inmediato.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const resultado = render(
    <MemoryRouter initialEntries={[ruta]}>
      <App auth={auth} api={api} queryClient={queryClient} />
      <RutaActual />
    </MemoryRouter>,
  );
  return { ...resultado, auth, fetch, queryClient };
}
