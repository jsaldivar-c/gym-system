// La app completa SIN el router ni las dependencias reales: main.tsx le pone <BrowserRouter>
// y Supabase; los tests le ponen <MemoryRouter> y versiones falsas. Igual que createApp(deps) en la API.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router";
import { convieneRefrescarAlVolver, convieneReintentar, type ApiClient } from "./api/api-client";
import { ApiContext } from "./api/api-context";
import type { AuthClient } from "./auth/auth-client";
import { Estructura } from "./componentes/Estructura";
import { PantallaCargando } from "./componentes/PantallaEstado";
import { AltaCliente } from "./paginas/AltaCliente";
import { Clientes } from "./paginas/Clientes";
import { Ficha } from "./paginas/Ficha";
import { FormularioPersonal } from "./paginas/FormularioPersonal";
import { FormularioPlan } from "./paginas/FormularioPlan";
import { Ingresos } from "./paginas/Ingresos";
import { Login } from "./paginas/Login";
import { DefinirContrasena } from "./paginas/DefinirContrasena";
import { EditarCliente } from "./paginas/EditarCliente";
import { Entradas } from "./paginas/Entradas";
import { Inicio } from "./paginas/Inicio";
import { Personal } from "./paginas/Personal";
import { Planes } from "./paginas/Planes";
import { Recuperar } from "./paginas/Recuperar";
import { ErrorDeConexion, NoEncontrada, SinAcceso, SinPermiso } from "./paginas/Paginas";
import { ROLES_INGRESOS, ROLES_PERSONAL, ROLES_PLANES, useSesion, type Rol } from "./sesion/sesion-context";
import { SesionProvider } from "./sesion/SesionProvider";

export interface AppDeps {
  auth: AuthClient;
  api: ApiClient;
  /** Los tests pasan uno sin reintentos. */
  queryClient?: QueryClient;
}

export function App({ auth, api, queryClient }: AppDeps) {
  // useState con función: el QueryClient se crea UNA vez, no en cada render.
  const [cliente] = useState(
    () =>
      queryClient ??
      new QueryClient({ defaultOptions: { queries: { retry: convieneReintentar, refetchOnWindowFocus: convieneRefrescarAlVolver } } }),
  );

  return (
    <QueryClientProvider client={cliente}>
      <ApiContext value={api}>
        <SesionProvider auth={auth} api={api}>
          <Routes>
            <Route path="/login" element={<Login />} />
            {/* Públicas: el enlace de los correos de Supabase llega aquí (spec 0020) */}
            <Route path="/recuperar" element={<Recuperar />} />
            <Route path="/definir-contrasena" element={<DefinirContrasena />} />
            <Route element={<RutasPrivadas />}>
              <Route index element={<Inicio />} />
              <Route path="entradas" element={<Entradas />} />
              <Route path="clientes" element={<Clientes />} />
              {/* "nuevo" es un segmento fijo: React Router lo prefiere sobre ":id", no se confunden */}
              <Route path="clientes/nuevo" element={<AltaCliente />} />
              <Route path="clientes/:id" element={<Ficha />} />
              <Route path="clientes/:id/cobrar" element={<Ficha cobrando />} />
              <Route path="clientes/:id/editar" element={<EditarCliente />} />
              <Route
                path="ingresos"
                element={
                  <SoloRoles roles={ROLES_INGRESOS}>
                    <Ingresos />
                  </SoloRoles>
                }
              />
              {/* Planes: la lista y su formulario, solo para quien puede cambiar precios */}
              <Route element={<SoloRoles roles={ROLES_PLANES} />}>
                <Route path="planes" element={<Planes />} />
                <Route path="planes/nuevo" element={<FormularioPlan />} />
                <Route path="planes/:id/editar" element={<FormularioPlan />} />
              </Route>
              <Route element={<SoloRoles roles={ROLES_PERSONAL} />}>
                <Route path="personal" element={<Personal />} />
                <Route path="personal/nuevo" element={<FormularioPersonal />} />
                <Route path="personal/:id/editar" element={<FormularioPersonal />} />
              </Route>
              <Route path="*" element={<NoEncontrada />} />
            </Route>
          </Routes>
        </SesionProvider>
      </ApiContext>
    </QueryClientProvider>
  );
}

/** El "guardia" de las rutas privadas: decide qué mostrar según el estado de la sesión. */
function RutasPrivadas() {
  const { estado } = useSesion();
  const location = useLocation();

  switch (estado) {
    case "cargando":
      return <PantallaCargando />;
    case "sin-sesion":
      // Recordamos a dónde iba para regresarlo ahí después del login.
      return <Navigate to="/login" replace state={{ desde: location.pathname + location.search }} />;
    case "sin-acceso":
      return <SinAcceso />;
    case "error":
      return <ErrorDeConexion />;
    case "con-perfil":
      return <Estructura />;
  }
}

/**
 * Oculta una sección a los roles que no la tienen. La seguridad REAL está en la API (403).
 * Sin children funciona como ruta "layout": protege a todas sus rutas hijas, que aparecen en <Outlet />.
 */
function SoloRoles({ roles, children = <Outlet /> }: { roles: readonly Rol[]; children?: ReactNode }) {
  const { perfil } = useSesion();
  return perfil && roles.includes(perfil.rol) ? children : <SinPermiso />;
}
