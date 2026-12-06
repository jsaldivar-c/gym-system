// Lee y valida las variables de entorno UNA vez, al arrancar.
// Si falta algo, la API no arranca: es mejor fallar pronto que fallar en la primera petición.

function requerida(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) {
    throw new Error(`Falta la variable de entorno ${nombre}. Revisa api/.env (copia .env.example).`);
  }
  return valor;
}

export interface Env {
  databaseUrl: string;
  supabaseUrl: string;
  /** La secret key de Supabase (spec 0018). Solo la usa auth-admin.ts. NUNCA al log ni al frontend. */
  supabaseSecretKey: string;
  webOrigin: string;
  port: number;
  /** Cuántos proxies hay delante de la API (spec 0022). 0 en local; 1 en Render. */
  proxies: number;
}

export function loadEnv(): Env {
  const port = Number(process.env["PORT"] ?? 3000);
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error(`PORT inválido: "${process.env["PORT"]}"`);
  }

  // En producción la petición llega a través del proxy del hosting: sin esto, todas las IPs
  // se verían como la del proxy y el límite de peticiones castigaría a todo el gimnasio junto.
  const proxies = Number(process.env["TRUST_PROXY"] ?? 0);
  if (!Number.isInteger(proxies) || proxies < 0) {
    throw new Error(`TRUST_PROXY inválido: "${process.env["TRUST_PROXY"]}" (usa 0, 1, 2...)`);
  }

  return {
    databaseUrl: requerida("DATABASE_URL"),
    supabaseUrl: requerida("SUPABASE_URL"),
    supabaseSecretKey: requerida("SUPABASE_SECRET_KEY"),
    webOrigin: requerida("WEB_ORIGIN"),
    port,
    proxies,
  };
}
