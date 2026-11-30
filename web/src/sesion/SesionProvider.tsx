// Junta las dos fuentes de la sesión:
//  1. Supabase dice SI hay sesión (y guarda el token).
//  2. La API dice QUIÉN eres (GET /me): nombre, rol y gimnasio.
// Y las resume en un solo "estado" que la UI puede leer con useSesion().
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiError, type ApiClient } from "../api/api-client";
import type { AuthClient } from "../auth/auth-client";
import { AuthContext, SesionContext, type EstadoSesion, type Perfil, type Sesion } from "./sesion-context";

export function SesionProvider({ auth, api, children }: { auth: AuthClient; api: ApiClient; children: ReactNode }) {
  const queryClient = useQueryClient();
  // null = todavía no sabemos. Guardamos SOLO si hay sesión, nunca el token.
  const [haySesion, setHaySesion] = useState<boolean | null>(null);

  useEffect(
    () =>
      auth.alCambiar((hay) => {
        // Al salir (o si la sesión vence) se borra TODA la caché: el siguiente usuario
        // de la misma tablet no debe ver nada del anterior.
        if (!hay) queryClient.clear();
        setHaySesion(hay);
      }),
    [auth, queryClient],
  );

  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => api.get<Perfil>("/me"),
    enabled: haySesion === true,
  });

  const status = me.error instanceof ApiError ? me.error.status : null;

  // 401 en CUALQUIER consulta (el perfil, la lista de clientes…) = el token ya no sirve.
  // Cerramos la sesión y Supabase nos avisará con alCambiar(false). Escuchamos la caché completa
  // para que ninguna página tenga que acordarse de hacerlo.
  useEffect(
    () =>
      queryClient.getQueryCache().subscribe((evento) => {
        if (evento.type !== "updated" || evento.action.type !== "error") return;
        const error = evento.action.error;
        if (error instanceof ApiError && error.status === 401) void auth.salir();
      }),
    [queryClient, auth],
  );

  const estado: EstadoSesion =
    haySesion === null
      ? "cargando"
      : !haySesion
        ? "sin-sesion"
        : me.data
          ? "con-perfil"
          : status === 403
            ? "sin-acceso"
            : me.isError && status !== 401
              ? "error"
              : "cargando";

  const valor = useMemo<Sesion>(
    () => ({
      estado,
      perfil: estado === "con-perfil" ? (me.data ?? null) : null,
      entrar: (correo, contrasena) => auth.entrar(correo, contrasena),
      salir: () => auth.salir(),
      reintentar: () => void me.refetch(),
    }),
    [estado, me, auth],
  );

  return (
    <AuthContext value={auth}>
      <SesionContext value={valor}>{children}</SesionContext>
    </AuthContext>
  );
}
