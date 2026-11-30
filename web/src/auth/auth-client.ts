// El "contrato" de autenticación que usa la app. Ningún componente importa Supabase:
// todos hablan con esta interfaz. Así los tests le pasan una versión falsa,
// igual que la API recibe repositorios falsos en createApp(deps).

export type ResultadoEntrar = { ok: true } | { ok: false; motivo: "credenciales" | "red" };
export type ResultadoRecuperar = { ok: true } | { ok: false; motivo: "limite" | "red" };
export type ResultadoDefinir = { ok: true } | { ok: false; motivo: "debil" | "repetida" | "sin-sesion" | "red" };

export interface AuthClient {
  /** El token vigente, pedido justo antes de usarlo. Nunca se guarda en el estado de React. */
  obtenerToken(): Promise<string | null>;
  /** Avisa si hay sesión o no. Llama al callback de inmediato con el estado actual. Devuelve cómo desuscribirse. */
  alCambiar(callback: (haySesion: boolean) => void): () => void;
  entrar(correo: string, contrasena: string): Promise<ResultadoEntrar>;
  salir(): Promise<void>;
  /** Pide el correo con el enlace para elegir contraseña (spec 0020). No dice si el correo existe. */
  pedirRecuperacion(correo: string): Promise<ResultadoRecuperar>;
  /** Cambia la contraseña de quien tiene la sesión abierta (la que abrió el enlace del correo). */
  definirContrasena(nueva: string): Promise<ResultadoDefinir>;
  /** ¿La app se abrió desde un enlace de Supabase que venía con error (caducado o ya usado)? */
  enlaceFallido(): boolean;
}
