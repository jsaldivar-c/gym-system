// Punto de entrada: arma las dependencias REALES y monta la app.
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";
import "./estilos/tokens.css";
import "./estilos/base.css";
import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { crearApiClient } from "./api/api-client";
import { App } from "./App";
import { crearAuthSupabase } from "./auth/supabase-auth";
import { leerConfig } from "./config";
import { ErrorDeConfig } from "./paginas/Paginas";

function armar(): ReactNode {
  try {
    const config = leerConfig(import.meta.env);
    const auth = crearAuthSupabase(config.supabaseUrl, config.supabaseAnonKey);
    const api = crearApiClient({ baseUrl: config.apiUrl, obtenerToken: auth.obtenerToken });
    return (
      <BrowserRouter>
        <App auth={auth} api={api} />
      </BrowserRouter>
    );
  } catch (error) {
    return <ErrorDeConfig mensaje={error instanceof Error ? error.message : String(error)} />;
  }
}

createRoot(document.getElementById("root")!).render(<StrictMode>{armar()}</StrictMode>);
