// El personal (spec 0019): la consulta compartida y las reglas de la API (spec 0018) traducidas a la pantalla.
// La pantalla solo evita ofrecer lo que va a fallar: quien hace cumplir las reglas es la API.
import { queryOptions } from "@tanstack/react-query";
import type { ApiClient } from "../api/api-client";
import type { Rol } from "../sesion/sesion-context";

export interface Miembro {
  id: string;
  nombre: string;
  email: string | null;
  rol: Rol;
  activo: boolean;
}

export function consultaPersonal(api: ApiClient) {
  return queryOptions({
    queryKey: ["personal"],
    queryFn: () => api.get<{ data: Miembro[] }>("/staff"),
  });
}

/** Los roles que puede asignar quien tiene `yo`. Nadie reparte más de lo que tiene: el dueño no da ADMIN. */
export function rolesQuePuedeDar(yo: Rol): Rol[] {
  return yo === "ADMIN" ? ["ADMIN", "DUENO", "RECEPCION"] : ["DUENO", "RECEPCION"];
}

/** ¿Puede `yo` abrir la edición de `miembro`? El dueño no cambia a un ADMIN. */
export const puedeEditar = (yo: Rol, miembro: Miembro) => yo === "ADMIN" || miembro.rol !== "ADMIN";

export interface CamposMiembro {
  nombre: string;
  rol: Rol;
  activo: boolean;
}

/** El cuerpo del PATCH: solo lo que cambió. `{}` si nada. */
export function armarCambiosMiembro(antes: CamposMiembro, ahora: CamposMiembro): Partial<CamposMiembro> {
  return {
    ...(ahora.nombre.trim() !== antes.nombre.trim() && { nombre: ahora.nombre.trim() }),
    ...(ahora.rol !== antes.rol && { rol: ahora.rol }),
    ...(ahora.activo !== antes.activo && { activo: ahora.activo }),
  };
}

export function faltantesInvitacion(c: { nombre: string; email: string }): Partial<Record<"nombre" | "email", string>> {
  return {
    ...(!c.nombre.trim() && { nombre: "Escribe el nombre" }),
    ...(!c.email.trim() && { email: "Escribe el correo" }),
  };
}
