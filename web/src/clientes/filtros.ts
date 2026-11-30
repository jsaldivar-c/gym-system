// Los filtros de la lista viven en la URL (?buscar=&estado=&pagina=).
// Estas funciones traducen entre la URL y lo que necesita la pantalla y la API.
import { ESTADOS, type Estado } from "./tipos";

export const POR_PAGINA = 20;

export interface Filtros {
  buscar: string;
  estado: Estado | null;
  pagina: number;
}

/** Lee la URL tolerando basura: un valor inválido se ignora en vez de provocar un 400 de la API. */
export function leerFiltros(params: URLSearchParams): Filtros {
  const buscar = (params.get("buscar") ?? "").trim().slice(0, 100); // la API acepta hasta 100
  const estado = params.get("estado");
  const pagina = Number(params.get("pagina"));
  return {
    buscar,
    estado: (ESTADOS as readonly string[]).includes(estado ?? "") ? (estado as Estado) : null,
    pagina: Number.isInteger(pagina) && pagina >= 1 ? pagina : 1,
  };
}

/** La URL de la pantalla: solo lo que no es el valor por defecto, para que quede corta y legible. */
export function aParamsUrl({ buscar, estado, pagina }: Filtros): URLSearchParams {
  const params = new URLSearchParams();
  if (buscar) params.set("buscar", buscar);
  if (estado) params.set("estado", estado);
  if (pagina > 1) params.set("pagina", String(pagina));
  return params;
}

/** La query para GET /clientes. */
export function aQueryApi(filtros: Filtros): string {
  const params = aParamsUrl({ ...filtros, pagina: 1 });
  params.set("pagina", String(filtros.pagina));
  params.set("porPagina", String(POR_PAGINA));
  return params.toString();
}
