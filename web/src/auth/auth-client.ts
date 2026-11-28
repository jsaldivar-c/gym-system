// El "contrato" de autenticación que usa la app. Ningún componente importa Supabase:
// todos hablan con esta interfaz. Así los tests le pasan una versión falsa,
// igual que la API recibe repositorios falsos en createApp(deps).

export type ResultadoEntrar = { ok: true } | { ok: false; motivo: "credenciales" | "red" };

export interface AuthClient {
  /** El token vigente, pedido justo antes de usarlo. Nunca se guarda en el estado de React. */
  obtenerToken(): Promise<string | null>;
  /** Avisa si hay sesión o no. Llama al callback de inmediato con el estado actual. Devuelve cómo desuscribirse. */
  alCambiar(callback: (haySesion: boolean) => void): () => void;
  entrar(correo: string, contrasena: string): Promise<ResultadoEntrar>;
  salir(): Promise<void>;
}
