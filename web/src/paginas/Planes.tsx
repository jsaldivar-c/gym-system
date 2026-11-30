// /planes: los planes que vende el gimnasio, activos e inactivos. Spec 0017.
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "react-router";
import { useApi } from "../api/api-context";
import { formatearDinero } from "../clientes/formato";
import ui from "../componentes/ui.module.css";
import { consultaPlanes, duracionTexto } from "../planes/formulario";
import css from "../componentes/Lista.module.css";

/** Lo que el formulario deja en `location.state` al regresar. */
export interface EstadoPlanes {
  guardado?: "creado" | "actualizado";
}

export function Planes() {
  const api = useApi();
  const location = useLocation();
  const planes = useQuery(consultaPlanes(api));
  const guardado = (location.state as EstadoPlanes | null)?.guardado;

  return (
    <main className={css.pagina}>
      <header className={css.encabezado}>
        <h1 className={css.titulo}>Planes</h1>
        <Link to="/planes/nuevo" className={ui.boton}>
          Nuevo plan
        </Link>
      </header>

      {guardado && (
        <p className={css.exito} role="status">
          {guardado === "creado" ? "Plan creado." : "Plan actualizado."}
        </p>
      )}

      {planes.isPending ? (
        <p role="status">Cargando planes…</p>
      ) : planes.isError ? (
        <div className={css.error}>
          <div className={ui.aviso} role="alert">
            No pudimos cargar los planes.
          </div>
          <button type="button" className={ui.boton} onClick={() => void planes.refetch()}>
            Reintentar
          </button>
        </div>
      ) : planes.data.data.length === 0 ? (
        <p className={css.vacio}>Aún no hay planes. Crea el primero para poder cobrar.</p>
      ) : (
        <ul className={css.lista}>
          {planes.data.data.map((p) => (
            <li key={p.id} className={css.tarjeta} data-inactivo={!p.activo || undefined}>
              <div>
                <p className={css.nombre}>
                  {p.nombre} <span className={css.estado}>{p.activo ? "Activo" : "Inactivo"}</span>
                </p>
                <p className={css.detalle}>
                  {duracionTexto(p.duracionMeses)} · <span className={css.precio}>{formatearDinero(p.precio)}</span>
                </p>
              </div>
              <Link to={`/planes/${p.id}/editar`} aria-label={`Editar ${p.nombre}`}>
                Editar
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
