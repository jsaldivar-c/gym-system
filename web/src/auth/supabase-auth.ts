// La implementación REAL de AuthClient, con Supabase Auth.
// Supabase guarda la sesión y RENUEVA el token antes de que venza: nosotros solo se lo pedimos.
import { createClient } from "@supabase/supabase-js";
import type { AuthClient } from "./auth-client";

/** Sin status = no hubo respuesta del servidor: es un problema de red. */
const esDeRed = (error: { name: string; status?: number }) => error.name === "AuthRetryableFetchError" || !error.status;

export function crearAuthSupabase(url: string, anonKey: string): AuthClient {
  // La URL con la que se abrió la app, ANTES de que Supabase la lea y la limpie.
  // Si un enlace del correo caducó, Supabase redirige con "#error=...&error_code=otp_expired".
  const enlaceConError = /[#&]error(_code)?=/.test(window.location.hash);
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
        return { ok: false, motivo: esDeRed(error) ? "red" : "credenciales" };
      } catch {
        return { ok: false, motivo: "red" };
      }
    },

    async salir() {
      await supabase.auth.signOut();
    },

    async pedirRecuperacion(correo) {
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(correo, {
          // Debe estar en Authentication → URL Configuration → Redirect URLs de Supabase.
          redirectTo: `${window.location.origin}/definir-contrasena`,
        });
        if (!error) return { ok: true };
        if (error.status === 429) return { ok: false, motivo: "limite" };
        if (esDeRed(error)) return { ok: false, motivo: "red" };
        // Cualquier otro error se trata como éxito: no revelamos si el correo existe.
        return { ok: true };
      } catch {
        return { ok: false, motivo: "red" };
      }
    },

    async definirContrasena(nueva) {
      try {
        const { error } = await supabase.auth.updateUser({ password: nueva });
        if (!error) return { ok: true };
        if (error.code === "weak_password") return { ok: false, motivo: "debil" };
        if (error.code === "same_password") return { ok: false, motivo: "repetida" };
        if (esDeRed(error)) return { ok: false, motivo: "red" };
        return { ok: false, motivo: "sin-sesion" };
      } catch {
        return { ok: false, motivo: "red" };
      }
    },

    enlaceFallido: () => enlaceConError,
  };
}
