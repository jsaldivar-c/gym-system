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
  return !(error instanceof ApiError && error.status < 500) && intentos < 2;
}

export interface ApiClient {
  get<T>(ruta: string): Promise<T>;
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

  return {
    async get<T>(ruta: string) {
      const token = await obtenerToken();
      const respuesta = await hacerFetch(`${base}${ruta}`, {
        headers: { Accept: "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
      });
      const cuerpo: unknown = await respuesta.json().catch(() => null);
      if (!respuesta.ok) throw new ApiError(respuesta.status, cuerpo);
      return cuerpo as T;
    },
  };
}
