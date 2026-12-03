// Tests de la spec 0022 (docs/specs/0022-salida-produccion.md): la API detrás del proxy del hosting.
import request from "supertest";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { loadEnv } from "../src/config/env.js";
import { crearAppDePrueba, crearClaves } from "./helpers.js";

let claves: Awaited<ReturnType<typeof crearClaves>>;
beforeAll(async () => {
  claves = await crearClaves();
});

/** Peticiones que le quedan a esa IP, según la cabecera RateLimit (draft-8: `"300-in-15min"; r=299; t=900`). */
function restantes(res: request.Response): number {
  const cabecera = String(res.headers["ratelimit"]);
  const r = /r=(\d+)/.exec(cabecera);
  if (!r) throw new Error(`Cabecera RateLimit inesperada: ${cabecera}`);
  return Number(r[1]);
}

describe("detrás de un proxy", () => {
  it("1. con TRUST_PROXY=1 cada IP real tiene su propio límite", async () => {
    const { app } = crearAppDePrueba({ keys: claves.jwks, proxies: 1 });
    const a1 = await request(app).get("/health").set("X-Forwarded-For", "203.0.113.1");
    const a2 = await request(app).get("/health").set("X-Forwarded-For", "203.0.113.1");
    const b1 = await request(app).get("/health").set("X-Forwarded-For", "203.0.113.2");

    expect(restantes(a2)).toBe(restantes(a1) - 1);
    // La segunda IP empieza desde cero: no comparte el contador con la primera
    expect(restantes(b1)).toBe(restantes(a1));
  });

  it("2. sin proxy de confianza, X-Forwarded-For se ignora (nadie puede inventarse otra IP)", async () => {
    const { app } = crearAppDePrueba({ keys: claves.jwks });
    const a1 = await request(app).get("/health").set("X-Forwarded-For", "203.0.113.1");
    const b1 = await request(app).get("/health").set("X-Forwarded-For", "203.0.113.2");

    expect(restantes(b1)).toBe(restantes(a1) - 1);
  });
});

it("3. el navegador puede recordar 10 minutos el permiso de CORS", async () => {
  const { app } = crearAppDePrueba({ keys: claves.jwks });
  const res = await request(app)
    .options("/clientes")
    .set("Origin", "http://localhost:5173")
    .set("Access-Control-Request-Method", "GET")
    .set("Access-Control-Request-Headers", "authorization");

  expect(res.status).toBe(204);
  expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
  expect(res.headers["access-control-max-age"]).toBe("600");
});

describe("TRUST_PROXY en el entorno", () => {
  const original = { ...process.env };
  const base = {
    DATABASE_URL: "postgres://x",
    SUPABASE_URL: "https://x.supabase.co",
    SUPABASE_SECRET_KEY: "sb_secret_prueba",
    WEB_ORIGIN: "http://localhost:5173",
  };
  afterEach(() => {
    process.env = { ...original };
  });

  it("4. por omisión es 0 (local)", () => {
    process.env = { ...base };
    expect(loadEnv().proxies).toBe(0);
  });

  it("5. acepta un número de saltos", () => {
    process.env = { ...base, TRUST_PROXY: "1" };
    expect(loadEnv().proxies).toBe(1);
  });

  it.each(["true", "-1", "1.5"])("6. rechaza %s para que la API no arranque mal configurada", (valor) => {
    process.env = { ...base, TRUST_PROXY: valor };
    expect(() => loadEnv()).toThrow(/TRUST_PROXY inválido/);
  });
});
