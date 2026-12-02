// /: el dashboard (spec 0014). Cuántos clientes hay en cada estado y, para ADMIN y DUENO, los ingresos del mes.
// Cada número es un enlace a la lista ya filtrada: el dashboard no repite la lista, es la puerta de entrada.
import { useQueries, useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { useApi } from "../api/api-context";
import { ETIQUETA_FILTRO, formatearDinero } from "../clientes/formato";
import type { ClienteConEstado, Estado, Pagina } from "../clientes/tipos";
import { Icono, type NombreIcono } from "../componentes/Icono";
import ui from "../componentes/ui.module.css";
import { contarEstado, contarTotal, fechaDeHoy, ORDEN_TARJETAS, PISTA } from "../inicio/resumen";
import { consultaIngresos } from "../ingresos/consulta";
import { ESTE_MES } from "../ingresos/periodo";
import { ROLES_INGRESOS, useSesion } from "../sesion/sesion-context";
import css from "./Inicio.module.css";

const CLASE: Record<Estado, string | undefined> = {
  VENCIDO: css.vencido,
  POR_VENCER: css.porVencer,
  ACTIVO: css.activo,
  SIN_MEMBRESIA: css.sinMembresia,
};

const ICONO: Record<Estado, NombreIcono> = {
  VENCIDO: "vencido",
  POR_VENCER: "porVencer",
  ACTIVO: "activo",
  SIN_MEMBRESIA: "sinMembresia",
};

const contarPagos = (n: number) => (n === 1 ? "1 pago" : `${n.toLocaleString("es-MX")} pagos`);

export function Inicio() {
  const api = useApi();
  const { perfil } = useSesion();
  const veIngresos = !!perfil && ROLES_INGRESOS.includes(perfil.rol);

  // Cuatro peticiones en paralelo. porPagina=1: solo nos interesa meta.total, no la lista.
  // Las llaves empiezan con "clientes": el alta y el cobro ya invalidan ["clientes"], así que esto se actualiza solo.
  const conteos = useQueries({
    queries: ORDEN_TARJETAS.map((estado) => ({
      queryKey: ["clientes", "conteo", estado],
      queryFn: async () => (await api.get<Pagina<ClienteConEstado>>(`/clientes?estado=${estado}&porPagina=1`)).meta.total,
    })),
  });

  const fallidos = conteos.filter((c) => c.isError);
  const cargando = conteos.some((c) => c.isPending);
  // Cada cliente tiene exactamente un estado: la suma es el total.
  const total = conteos.every((c) => c.isSuccess) ? conteos.reduce((suma, c) => suma + (c.data ?? 0), 0) : null;

  return (
    <main className={css.pagina}>
      <header>
        <h1 className={css.titulo}>Hola, {perfil?.nombre.split(" ")[0]}</h1>
        <p className={css.fecha}>{fechaDeHoy()}</p>
      </header>

      <section aria-labelledby="titulo-clientes" aria-busy={cargando} className={css.seccion}>
        <h2 id="titulo-clientes" className={css.subtitulo}>
          Clientes
        </h2>

        {fallidos.length > 0 && (
          <div className={css.error}>
            <div className={ui.aviso} role="alert">
              No pudimos cargar los números.
            </div>
            {/* Solo se vuelve a pedir lo que falló: lo que ya llegó bien se queda. */}
            <button type="button" className={ui.boton} onClick={() => fallidos.forEach((c) => void c.refetch())}>
              Reintentar
            </button>
          </div>
        )}

        <ul className={css.tarjetas}>
          {ORDEN_TARJETAS.map((estado, i) => {
            const n = conteos[i]!.data;
            const idPista = `pista-${estado}`;
            return (
              <li key={estado}>
                <Link
                  to={`/clientes?estado=${estado}`}
                  className={`${css.tarjeta} ${CLASE[estado] ?? ""}`}
                  // El nombre que anuncia un lector de pantalla: "12 vencidos". La pista va como descripción.
                  aria-label={n === undefined ? `${ETIQUETA_FILTRO[estado]}: cargando` : contarEstado(n, estado)}
                  aria-describedby={idPista}
                >
                  <span className={css.cabeza}>
                    <span className={css.chip}>
                      <Icono nombre={ICONO[estado]} />
                    </span>
                    <span className={css.estado}>{ETIQUETA_FILTRO[estado]}</span>
                  </span>
                  <span className={css.numero}>{n === undefined ? "…" : n.toLocaleString("es-MX")}</span>
                  <span className={css.pista} id={idPista}>
                    {PISTA[estado]}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        {total === 0 ? (
          <p className={css.pie}>
            Aún no hay clientes.{" "}
            <Link to="/clientes/nuevo" className={ui.boton}>
              Registrar cliente
            </Link>
          </p>
        ) : (
          total !== null && (
            <p className={css.pie}>
              {contarTotal(total)} · <Link to="/clientes">Ver todos</Link>
            </p>
          )
        )}
      </section>

      {veIngresos && <TarjetaIngresos />}
    </main>
  );
}

/** Los ingresos del mes. Usa la MISMA consulta que la pantalla de Ingresos con "Este mes": comparten la caché. */
function TarjetaIngresos() {
  const api = useApi();
  const { data, isPending, isError, refetch } = useQuery(consultaIngresos(api, ESTE_MES));

  return (
    <section aria-labelledby="titulo-ingresos" className={css.seccion}>
      <h2 id="titulo-ingresos" className={css.subtitulo}>
        Ingresos del mes
      </h2>
      <div className={css.ingresos}>
        {isPending ? (
          <p role="status">Cargando ingresos…</p>
        ) : isError ? (
          <>
            <div className={ui.aviso} role="alert">
              No pudimos cargar los ingresos.
            </div>
            <button type="button" className={ui.boton} onClick={() => void refetch()}>
              Reintentar
            </button>
          </>
        ) : (
          <>
            <span className={css.chipDinero}>
              <Icono nombre="ingresos" />
            </span>
            <p className={css.dinero}>{formatearDinero(data.total)}</p>
            <p className={css.pista}>{contarPagos(data.pagos)} este mes</p>
            <Link to="/ingresos">Ver ingresos</Link>
          </>
        )}
      </div>
    </section>
  );
}
