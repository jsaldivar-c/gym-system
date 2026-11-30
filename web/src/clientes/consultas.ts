// Consultas que comparten varias pantallas. Con queryOptions, la llave y la función viven juntas:
// quien la use pide lo mismo y lee la misma entrada de la caché.
import { queryOptions } from "@tanstack/react-query";
import type { ApiClient } from "../api/api-client";
import type { ClienteConEstado } from "./tipos";

/** Un cliente con su estado. La usan la ficha (spec 0011) y la edición (spec 0015). */
export function consultaCliente(api: ApiClient, id: string) {
  return queryOptions({
    queryKey: ["cliente", id],
    queryFn: () => api.get<ClienteConEstado>(`/clientes/${encodeURIComponent(id)}`),
  });
}
