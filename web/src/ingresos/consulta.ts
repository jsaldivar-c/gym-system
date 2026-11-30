// La consulta del reporte de ingresos, en un solo lugar: la usan la pantalla de Ingresos (spec 0013)
// y la tarjeta del dashboard (spec 0014). Al compartir la MISMA llave, comparten la caché:
// lo que cargó una, la otra lo muestra al instante.
import { queryOptions } from "@tanstack/react-query";
import type { ApiClient } from "../api/api-client";
import type { ReporteIngresos } from "../clientes/tipos";
import { aParams, type Periodo } from "./periodo";

export function consultaIngresos(api: ApiClient, periodo: Periodo) {
  return queryOptions({
    queryKey: ["ingresos", periodo],
    queryFn: () => {
      const query = aParams(periodo).toString();
      return api.get<ReporteIngresos>(`/reportes/ingresos${query ? `?${query}` : ""}`);
    },
  });
}
