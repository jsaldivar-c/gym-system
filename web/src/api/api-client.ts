// Cliente de la API: agrega el token a cada petición y convierte las respuestas
// que no son 2xx en un ApiError con su status, para que la UI decida qué mostrar.

export class ApiError extends Error {
  readonly status: number;
  readonly cuerpo: unknown;

  constructor(status: number, cuerpo: unknown) {
    super(`La API respondió ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.cuerpo = cuerpo;
  }
}

/** Política de reintentos para TanStack Query: un 4xx no se arregla reintentando; un error de red o un 5xx, quizá sí. */
export function convieneReintentar(intentos: number, error: unknown): boolean {
  return !esErrorDeLaPeticion(error) && intentos < 2;
}

/**
 * Al volver a la pestaña, TanStack Query vuelve a pedir lo que ya está viejo. Con un 4xx no tiene caso:
 * un rango de fechas inválido o un cliente que no existe siguen igual, y la pantalla parpadearía en "Cargando…".
 */
export function convieneRefrescarAlVolver(query: { state: { error: unknown } }): boolean {
  return !esErrorDeLaPeticion(query.state.error);
}

/** Un 4xx: el problema está en lo que pedimos, no en la red ni en el servidor. */
const esErrorDeLaPeticion = (error: unknown) => error instanceof ApiError && error.status < 500;

export interface ApiClient {
  get<T>(ruta: string): Promise<T>;
  /** Manda `cuerpo` como JSON. */
  post<T>(ruta: string, cuerpo: unknown): Promise<T>;
  /** Cambia solo los campos que vienen en `cuerpo`, como JSON. */
  patch<T>(ruta: string, cuerpo: unknown): Promise<T>;
  /** Borra; la API responde 204 sin cuerpo. */
  delete(ruta: string): Promise<void>;
}

/** Los `detalles` de un 400 de la API: `[{ campo, mensaje }]`. Vacío si el error no los trae. */
export function detallesDe(error: unknown): { campo: string; mensaje: string }[] {
  if (!(error instanceof ApiError) || error.status !== 400) return [];
  const detalles = (error.cuerpo as { detalles?: unknown } | null)?.detalles;
  return Array.isArray(detalles) ? detalles : [];
}

/** Un campo de texto extra del cuerpo de un error (por ejemplo, el `codigo` de un 409), si lo trae. */
export function campoDe(error: unknown, campo: string): string | null {
  if (!(error instanceof ApiError)) return null;
  const valor = (error.cuerpo as Record<string, unknown> | null)?.[campo];
  return typeof valor === "string" ? valor : null;
}

/** El `mensaje` de un error de la API (por ejemplo, el de un 409), si lo trae. */
export function mensajeDe(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  const mensaje = (error.cuerpo as { mensaje?: unknown } | null)?.mensaje;
  return typeof mensaje === "string" ? mensaje : null;
}

export function crearApiClient({
  baseUrl,
  obtenerToken,
  fetch: hacerFetch = globalThis.fetch.bind(globalThis),
}: {
  baseUrl: string;
  obtenerToken: () => Promise<string | null>;
  /** Los tests pasan un fetch falso. */
  fetch?: typeof globalThis.fetch;
}): ApiClient {
  const base = baseUrl.replace(/\/+$/, "");

  async function pedir<T>(metodo: "GET" | "POST" | "PATCH" | "DELETE", ruta: string, cuerpo?: unknown): Promise<T> {
    const token = await obtenerToken();
    const respuesta = await hacerFetch(`${base}${ruta}`, {
      method: metodo,
      headers: {
        Accept: "application/json",
        ...(cuerpo !== undefined && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      ...(cuerpo !== undefined && { body: JSON.stringify(cuerpo) }),
    });
    const datos: unknown = await respuesta.json().catch(() => null);
    if (!respuesta.ok) throw new ApiError(respuesta.status, datos);
    return datos as T;
  }

  return {
    get: (ruta) => pedir("GET", ruta),
    post: (ruta, cuerpo) => pedir("POST", ruta, cuerpo),
    patch: (ruta, cuerpo) => pedir("PATCH", ruta, cuerpo),
    delete: async (ruta) => {
      await pedir("DELETE", ruta);
    },
  };
}
