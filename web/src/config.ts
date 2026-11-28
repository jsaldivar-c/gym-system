// Lee las variables de entorno de Vite. Si falta alguna, falla con un mensaje que dice CUÁL,
// en vez de dejar que la app truene más adelante con un error confuso.
// OJO: todo lo que empieza con VITE_ termina dentro del JavaScript que descarga el navegador.

export interface Config {
  supabaseUrl: string;
  supabaseAnonKey: string;
  apiUrl: string;
}

const VARIABLES = {
  supabaseUrl: "VITE_SUPABASE_URL",
  supabaseAnonKey: "VITE_SUPABASE_ANON_KEY",
  apiUrl: "VITE_API_URL",
} as const satisfies Record<keyof Config, string>;

export function leerConfig(env: Record<string, string | undefined>): Config {
  const config = {} as Config;
  for (const [campo, variable] of Object.entries(VARIABLES) as [keyof Config, string][]) {
    const valor = env[variable]?.trim();
    if (!valor) throw new Error(`Falta la variable ${variable} en web/.env (copia web/.env.example).`);
    config[campo] = valor;
  }
  return config;
}
