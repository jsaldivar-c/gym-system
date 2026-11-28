// Pone el ApiClient al alcance de cualquier página con useApi(), sin pasarlo por props.
// App lo provee con la API real (main.tsx) o la falsa (tests).
import { createContext, useContext } from "react";
import type { ApiClient } from "./api-client";

export const ApiContext = createContext<ApiClient | null>(null);

export function useApi(): ApiClient {
  const api = useContext(ApiContext);
  if (!api) throw new Error("useApi debe usarse dentro de <ApiContext>");
  return api;
}
