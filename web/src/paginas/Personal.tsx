// /personal: quién trabaja en el gimnasio y con qué rol. Spec 0019.
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "react-router";
import { useApi } from "../api/api-context";
import css from "../componentes/Lista.module.css";
import ui from "../componentes/ui.module.css";
import { consultaPersonal, puedeEditar } from "../personal/formulario";
import { NOMBRE_ROL, useSesion } from "../sesion/sesion-context";

/** Lo que los formularios dejan en `location.state` al regresar. */
export interface EstadoPersonal {
  aviso?: string;
}

export function Personal() {
  const api = useApi();
  const { perfil } = useSesion();
  const location = useLocation();
  const personal = useQuery(consultaPersonal(api));
  const aviso = (location.state as EstadoPersonal | null)?.aviso;

  if (!perfil) return null;

  return (
    <main className={css.pagina}>
      <header className={css.encabezado}>
        <h1 className={css.titulo}>Personal</h1>
        <Link to="/personal/nuevo" className={ui.boton}>
          Invitar
        </Link>
      </header>

      {aviso && (
        <p className={css.exito} role="status">
          {aviso}
        </p>
      )}

      {personal.isPending ? (
        <p role="status">Cargando personal…</p>
      ) : personal.isError ? (
        <div className={css.error}>
          <div className={ui.aviso} role="alert">
            No pudimos cargar al personal.
          </div>
          <button type="button" className={ui.boton} onClick={() => void personal.refetch()}>
            Reintentar
          </button>
        </div>
      ) : (
        <ul className={css.lista} aria-label="Personal">
          {personal.data.data.map((m) => (
            <li key={m.id} className={css.tarjeta} data-inactivo={!m.activo || undefined}>
              <div>
                <p className={css.nombre}>
                  {m.nombre}
                  {m.id === perfil.id && <span className={css.tu}>Tú</span>}{" "}
                  <span className={css.estado}>
                    {NOMBRE_ROL[m.rol]}
                    {!m.activo && " · Dado de baja"}
                  </span>
                </p>
                <p className={css.detalle}>{m.email ?? "Sin correo"}</p>
              </div>
              {puedeEditar(perfil.rol, m) && (
                <Link to={`/personal/${m.id}/editar`} aria-label={`Editar a ${m.nombre}`}>
                  Editar
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
