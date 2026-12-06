// La estructura de las páginas privadas: barra lateral con las secciones y el contenido de la ruta (<Outlet />).
// <Outlet /> es como un <slot> en LitElement: el hueco donde React Router pone la página actual.
// En el celular la barra lateral se esconde y se abre con el botón ☰ (spec 0021).
import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router";
import { useTema } from "../estilos/tema";
import { NOMBRE_ROL, ROLES_INGRESOS, ROLES_PERSONAL, ROLES_PLANES, useSesion, type Rol } from "../sesion/sesion-context";
import css from "./Estructura.module.css";
import { Icono, type NombreIcono } from "./Icono";
import { iniciales } from "./iniciales";

interface Seccion {
  ruta: string;
  nombre: string;
  icono: NombreIcono;
  /** Si se omite, la ven todos los roles. */
  roles?: readonly Rol[];
}

const SECCIONES: Seccion[] = [
  { ruta: "/", nombre: "Inicio", icono: "inicio" },
  // Recepción la tiene abierta todo el día (spec 0024)
  { ruta: "/entradas", nombre: "Entradas", icono: "entradas" },
  { ruta: "/clientes", nombre: "Clientes", icono: "clientes" },
  { ruta: "/ingresos", nombre: "Ingresos", icono: "ingresos", roles: ROLES_INGRESOS },
  { ruta: "/planes", nombre: "Planes", icono: "planes", roles: ROLES_PLANES },
  { ruta: "/personal", nombre: "Personal", icono: "personal", roles: ROLES_PERSONAL },
];

export function Estructura() {
  const { perfil, salir } = useSesion();
  const { tema, cambiar } = useTema();
  const [menuAbierto, setMenuAbierto] = useState(false);

  // Escape cierra el menú del celular, como cualquier panel que se abre encima.
  useEffect(() => {
    if (!menuAbierto) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuAbierto(false);
    };
    document.addEventListener("keydown", alTeclear);
    return () => document.removeEventListener("keydown", alTeclear);
  }, [menuAbierto]);

  if (!perfil) return null; // RutasPrivadas solo nos muestra con perfil; esto lo deja claro a TypeScript

  const visibles = SECCIONES.filter((s) => !s.roles || s.roles.includes(perfil.rol));
  const oscuro = tema === "oscuro";

  return (
    <div className={css.app} data-menu={menuAbierto ? "abierto" : undefined}>
      {/* Solo en el celular: la barra de arriba con el botón del menú */}
      <header className={css.barraMovil}>
        <button
          type="button"
          className={css.botonMenu}
          aria-expanded={menuAbierto}
          aria-controls="barra-lateral"
          onClick={() => setMenuAbierto((v) => !v)}
        >
          <Icono nombre={menuAbierto ? "cerrar" : "menu"} />
          <span className="solo-lector">Menú</span>
        </button>
        <p className={css.gimnasioMovil}>{perfil.gimnasio.nombre}</p>
      </header>

      <aside id="barra-lateral" className={css.lateral}>
        <div className={css.marca}>
          <p className={css.gimnasio}>{perfil.gimnasio.nombre}</p>
          <div className={css.moleteado} aria-hidden="true" />
        </div>

        <nav className={css.nav} aria-label="Secciones">
          <ul className={css.navLista}>
            {visibles.map((s) => (
              <li key={s.ruta}>
                {/* NavLink agrega aria-current="page" solo; `end` evita que "/" quede activo en todas */}
                <NavLink to={s.ruta} end={s.ruta === "/"} className={css.navEnlace} onClick={() => setMenuAbierto(false)}>
                  <Icono nombre={s.icono} className={css.navIcono} />
                  <span>{s.nombre}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className={css.pieLateral}>
          <button type="button" className={css.botonLateral} onClick={cambiar}>
            <Icono nombre={oscuro ? "sol" : "luna"} />
            {oscuro ? "Tema claro" : "Tema oscuro"}
          </button>

          <div className={css.usuario}>
            <span className={css.avatar} aria-hidden="true">
              {iniciales(perfil.nombre)}
            </span>
            <span className={css.quien}>
              <span className={css.nombre}>{perfil.nombre}</span>
              <span className={css.rol}>{NOMBRE_ROL[perfil.rol]}</span>
            </span>
          </div>

          <button type="button" className={css.botonLateral} onClick={() => void salir()}>
            <Icono nombre="salir" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* El velo detrás del menú abierto en el celular: tocarlo lo cierra */}
      <div className={css.velo} aria-hidden="true" onClick={() => setMenuAbierto(false)} />

      <div className={css.contenido}>
        <Outlet />
      </div>
    </div>
  );
}
