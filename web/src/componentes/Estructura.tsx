// La estructura de las páginas privadas: cabecera, navegación y el contenido de la ruta (<Outlet />).
// <Outlet /> es como un <slot> en LitElement: el hueco donde React Router pone la página actual.
import { NavLink, Outlet } from "react-router";
import { NOMBRE_ROL, ROLES_INGRESOS, ROLES_PERSONAL, ROLES_PLANES, useSesion, type Rol } from "../sesion/sesion-context";
import css from "./Estructura.module.css";

interface Seccion {
  ruta: string;
  nombre: string;
  /** Si se omite, la ven todos los roles. */
  roles?: readonly Rol[];
}

const SECCIONES: Seccion[] = [
  { ruta: "/", nombre: "Inicio" },
  { ruta: "/clientes", nombre: "Clientes" },
  { ruta: "/ingresos", nombre: "Ingresos", roles: ROLES_INGRESOS },
  { ruta: "/planes", nombre: "Planes", roles: ROLES_PLANES },
  { ruta: "/personal", nombre: "Personal", roles: ROLES_PERSONAL },
];

export function Estructura() {
  const { perfil, salir } = useSesion();
  if (!perfil) return null; // RutasPrivadas solo nos muestra con perfil; esto lo deja claro a TypeScript

  const visibles = SECCIONES.filter((s) => !s.roles || s.roles.includes(perfil.rol));

  return (
    <div className={css.app}>
      <header className={css.cabecera}>
        <div className={css.cabeceraInterior}>
          <p className={css.gimnasio}>{perfil.gimnasio.nombre}</p>
          <div className={css.usuario}>
            <span className={css.nombre}>{perfil.nombre}</span>
            <span className={css.rol}>{NOMBRE_ROL[perfil.rol]}</span>
            <button type="button" className={css.salir} onClick={() => void salir()}>
              Cerrar sesión
            </button>
          </div>
        </div>
        <div className={css.moleteado} aria-hidden="true" />
      </header>

      <nav className={css.nav} aria-label="Secciones">
        <ul className={css.navLista}>
          {visibles.map((s) => (
            <li key={s.ruta}>
              {/* NavLink agrega aria-current="page" solo; `end` evita que "/" quede activo en todas */}
              <NavLink to={s.ruta} end={s.ruta === "/"} className={css.navEnlace}>
                {s.nombre}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className={css.contenido}>
        <Outlet />
      </div>
    </div>
  );
}
