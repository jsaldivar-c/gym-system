// La implementación REAL de AuthClient, con Supabase Auth.
// Supabase guarda la sesión y RENUEVA el token antes de que venza: nosotros solo se lo pedimos.
import { createClient } from "@supabase/supabase-js";
import type { AuthClient } from "./auth-client";

export function crearAuthSupabase(url: string, anonKey: string): AuthClient {
  const supabase = createClient(url, anonKey);

  return {
    async obtenerToken() {
      const { data } = await supabase.auth.getSession();
      return data.session?.access_token ?? null;
    },

    alCambiar(callback) {
      // onAuthStateChange dispara INITIAL_SESSION al suscribirse: cumple "llama de inmediato".
      const { data } = supabase.auth.onAuthStateChange((_evento, sesion) => callback(sesion !== null));
      return () => data.subscription.unsubscribe();
    },

    async entrar(correo, contrasena) {
      try {
        const { error } = await supabase.auth.signInWithPassword({ email: correo, password: contrasena });
        if (!error) return { ok: true };
        // Sin respuesta del servidor (status 0 o error "reintentable") = problema de red.
        // Cualquier otro error se reporta igual, para no revelar si el correo existe.
        const esRed = error.name === "AuthRetryableFetchError" || !error.status;
        return { ok: false, motivo: esRed ? "red" : "credenciales" };
      } catch {
        return { ok: false, motivo: "red" };
      }
    },

    async salir() {
      await supabase.auth.signOut();
    },
  };
}
