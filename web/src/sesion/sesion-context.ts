// El Context de la sesión y su hook. Va separado del Provider para que Vite pueda
// recargar los componentes al instante (Fast Refresh solo funciona si un archivo exporta solo componentes).
import { createContext, useContext } from "react";
import type { ResultadoEntrar } from "../auth/auth-client";

export type Rol = "ADMIN" | "DUENO" | "RECEPCION";

export interface Perfil {
  id: string;
  nombre: string;
  rol: Rol;
  gimnasio: { id: string; nombre: string };
}

export type EstadoSesion = "cargando" | "sin-sesion" | "con-perfil" | "sin-acceso" | "error";

export interface Sesion {
  estado: EstadoSesion;
  /** Solo existe cuando estado = "con-perfil". */
  perfil: Perfil | null;
  entrar: (correo: string, contrasena: string) => Promise<ResultadoEntrar>;
  salir: () => Promise<void>;
  reintentar: () => void;
}

export const SesionContext = createContext<Sesion | null>(null);

export function useSesion(): Sesion {
  const sesion = useContext(SesionContext);
  if (!sesion) throw new Error("useSesion debe usarse dentro de <SesionProvider>");
  return sesion;
}

/** Quién ve el dinero (pestaña Ingresos y la tarjeta del dashboard). La API lo exige igual (403). */
export const ROLES_INGRESOS: readonly Rol[] = ["ADMIN", "DUENO"];
/** Quién puede anular un pago (spec 0007). */
export const ROLES_ANULAR: readonly Rol[] = ["ADMIN", "DUENO"];
/** Quién crea planes y cambia precios (spec 0003). */
export const ROLES_PLANES: readonly Rol[] = ["ADMIN", "DUENO"];
/** Quién invita, cambia de rol o da de baja al personal (spec 0018). */
export const ROLES_PERSONAL: readonly Rol[] = ["ADMIN", "DUENO"];

export const NOMBRE_ROL: Record<Rol, string> = {
  ADMIN: "Administración",
  DUENO: "Dueño",
  RECEPCION: "Recepción",
};
