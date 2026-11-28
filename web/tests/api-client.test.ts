// Casos 16 y 17 de la spec 0009: el cliente de la API y la lectura de la configuración.
import { describe, expect, it, vi } from "vitest";
import { ApiError, convieneReintentar, crearApiClient } from "../src/api/api-client";
import { leerConfig } from "../src/config";

const respuesta = (status: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status });

describe("ApiClient (caso 16)", () => {
  it("usa la URL base (sin doble /), agrega el token y devuelve el JSON", async () => {
    const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => respuesta(200, { ok: 1 }));
    const api = crearApiClient({ baseUrl: "http://api.test/", obtenerToken: async () => "abc", fetch });

    expect(await api.get("/me")).toEqual({ ok: 1 });
    expect(fetch.mock.calls[0]![0]).toBe("http://api.test/me");
    expect(new Headers(fetch.mock.calls[0]![1]?.headers).get("Authorization")).toBe("Bearer abc");
  });

  it("sin token, no manda la cabecera Authorization", async () => {
    const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => respuesta(200, {}));
    await crearApiClient({ baseUrl: "http://api.test", obtenerToken: async () => null, fetch }).get("/health");
    expect(new Headers(fetch.mock.calls[0]![1]?.headers).has("Authorization")).toBe(false);
  });

  it("una respuesta que no es 2xx lanza ApiError con su status y cuerpo", async () => {
    const fetch = vi.fn(async () => respuesta(404, { error: "Not Found" }));
    const error = await crearApiClient({ baseUrl: "http://api.test", obtenerToken: async () => "abc", fetch })
      .get("/x")
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, cuerpo: { error: "Not Found" } });
  });
});

describe("convieneReintentar", () => {
  it("reintenta errores de red y 5xx hasta 2 veces; nunca un 4xx", () => {
    expect(convieneReintentar(0, new TypeError("Failed to fetch"))).toBe(true);
    expect(convieneReintentar(1, new ApiError(503, null))).toBe(true);
    expect(convieneReintentar(2, new ApiError(503, null))).toBe(false);
    expect(convieneReintentar(0, new ApiError(401, null))).toBe(false);
    expect(convieneReintentar(0, new ApiError(403, null))).toBe(false);
  });
});

describe("leerConfig (caso 17)", () => {
  const completa = {
    VITE_SUPABASE_URL: "https://x.supabase.co",
    VITE_SUPABASE_ANON_KEY: "sb_publishable_x",
    VITE_API_URL: "http://localhost:3000",
  };

  it("devuelve la configuración cuando están todas", () => {
    expect(leerConfig(completa)).toEqual({
      supabaseUrl: "https://x.supabase.co",
      supabaseAnonKey: "sb_publishable_x",
      apiUrl: "http://localhost:3000",
    });
  });

  it.each(Object.keys(completa))("si falta %s, el error la nombra", (variable) => {
    expect(() => leerConfig({ ...completa, [variable]: "  " })).toThrow(variable);
  });
});
