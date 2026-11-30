// Acciones de administrador sobre Supabase Auth (spec 0018): invitar y borrar usuarios.
// Es el ÚNICO lugar que usa la secret key de Supabase. Esa llave se salta todas las reglas de
// seguridad de Supabase: por eso vive solo aquí, y el resto de la API solo ve esta interfaz.
import { createClient } from "@supabase/supabase-js";

export type ResultadoInvitar = { ok: true; id: string } | { ok: false; motivo: "email-ocupado" | "fallo"; detalle?: string };

export interface AuthAdmin {
  /** Crea el usuario en Supabase Auth y le manda el correo de invitación. */
  invitar(email: string): Promise<ResultadoInvitar>;
  /** Borra un usuario de Supabase Auth. Se usa solo para deshacer una invitación a medias. */
  borrar(id: string): Promise<void>;
}

export function createSupabaseAuthAdmin({
  supabaseUrl,
  secretKey,
  redirigirA,
}: {
  supabaseUrl: string;
  secretKey: string;
  /** A dónde lleva el enlace del correo: la pantalla donde la persona elige su contraseña. */
  redirigirA: string;
}): AuthAdmin {
  // Sin sesión ni refresco de tokens: es un cliente de servidor, no un usuario con sesión.
  const supabase = createClient(supabaseUrl, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });

  return {
    async invitar(email) {
      const { data, error } = await supabase.auth.admin.inviteUserByEmail(email, { redirectTo: redirigirA });
      if (!error && data.user) return { ok: true, id: data.user.id };
      // "email_exists": ya hay una cuenta con ese correo (de este u otro gimnasio).
      if (error?.code === "email_exists" || error?.code === "user_already_exists") return { ok: false, motivo: "email-ocupado" };
      // Solo el código y el estado: el mensaje de Supabase puede incluir el email.
      return { ok: false, motivo: "fallo", detalle: `${error?.status ?? "?"} ${error?.code ?? "sin código"}` };
    },

    async borrar(id) {
      const { error } = await supabase.auth.admin.deleteUser(id);
      if (error) throw new Error(`No se pudo borrar el usuario de Auth: ${error.status ?? "?"} ${error.code ?? ""}`);
    },
  };
}
