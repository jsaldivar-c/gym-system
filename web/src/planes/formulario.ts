// Los planes (spec 0017): consulta compartida y funciones puras del formulario.
import { queryOptions } from "@tanstack/react-query";
import type { ApiClient } from "../api/api-client";
import type { Plan } from "../clientes/tipos";

/** Todos los planes, también los inactivos. La llave cuelga de ["planes"]: invalidar eso refresca esta lista y la del cobro. */
export function consultaPlanes(api: ApiClient) {
  return queryOptions({
    queryKey: ["planes", "todos"],
    queryFn: () => api.get<{ data: Plan[] }>("/planes?incluirInactivos=true"),
  });
}

/** Lo que hay en el formulario. La duración es número: viene de un <select>. */
export interface CamposPlan {
  nombre: string;
  precio: string;
  duracionMeses: number;
  activo: boolean;
}

export const PLAN_VACIO: CamposPlan = { nombre: "", precio: "", duracionMeses: 1, activo: true };

export const camposDePlan = (p: Plan): CamposPlan => ({
  nombre: p.nombre,
  precio: p.precio,
  duracionMeses: p.duracionMeses,
  activo: p.activo,
});

/** "$1,500.00 " → "1500.00". Solo quita adornos: el formato lo valida la API (la fuente de verdad). */
export const limpiarPrecio = (texto: string) => texto.replace(/[$,\s]/g, "");

/** "550" y "550.00" son el mismo precio. Se compara como texto, sin pasar por float. */
export function mismoPrecio(a: string, b: string): boolean {
  const normal = (v: string) => {
    const limpio = limpiarPrecio(v);
    if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return limpio; // inválido: que lo diga la API
    const [enteros = "0", decimales = ""] = limpio.split(".");
    return `${enteros.replace(/^0+(?=\d)/, "")}.${decimales.padEnd(2, "0")}`;
  };
  return normal(a) === normal(b);
}

/** El cuerpo del PATCH: solo lo que cambió. `{}` si nada. */
export function armarCambiosPlan(antes: CamposPlan, ahora: CamposPlan): Partial<CamposPlan> {
  return {
    ...(ahora.nombre.trim() !== antes.nombre.trim() && { nombre: ahora.nombre.trim() }),
    ...(!mismoPrecio(ahora.precio, antes.precio) && { precio: limpiarPrecio(ahora.precio) }),
    ...(ahora.duracionMeses !== antes.duracionMeses && { duracionMeses: ahora.duracionMeses }),
    ...(ahora.activo !== antes.activo && { activo: ahora.activo }),
  };
}

export function faltantesPlan(c: CamposPlan): Partial<Record<"nombre" | "precio", string>> {
  return {
    ...(!c.nombre.trim() && { nombre: "Escribe el nombre" }),
    ...(!limpiarPrecio(c.precio) && { precio: "Escribe el precio" }),
  };
}

export const duracionTexto = (meses: number) => (meses === 1 ? "1 mes" : `${meses} meses`);
