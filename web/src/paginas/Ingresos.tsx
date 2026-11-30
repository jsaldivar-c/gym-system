// /ingresos: cuánto entró en un periodo, por método y por día. Spec 0013. Solo ADMIN y DUENO.
// Como en la lista de clientes, la URL es la fuente de verdad del periodo.
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { detallesDe } from "../api/api-client";
import { useApi } from "../api/api-context";
import { ETIQUETA_METODO, formatearDinero, formatearFecha } from "../clientes/formato";
import type { ReporteIngresos } from "../clientes/tipos";
import ui from "../componentes/ui.module.css";
import { aParams, atajoDe, ATAJOS, ETIQUETA_ATAJO, hoyLocal, leerPeriodo, periodoDe, porcentaje, type Periodo } from "../ingresos/periodo";
import css from "./Ingresos.module.css";

const contarPagos = (n: number) => (n === 1 ? "1 pago" : `${n.toLocaleString("es-MX")} pagos`);

export function Ingresos() {
  const api = useApi();
  const [params, setParams] = useSearchParams();
  const periodo = leerPeriodo(params);
  const hoy = hoyLocal();
  const atajoActual = atajoDe(periodo, hoy);

  const consulta = useQuery({
    queryKey: ["ingresos", periodo],
    queryFn: () => {
      const query = aParams(periodo).toString();
      return api.get<ReporteIngresos>(`/reportes/ingresos${query ? `?${query}` : ""}`);
    },
    // Al cambiar de periodo se sigue viendo el anterior (atenuado) mientras llega el nuevo.
    placeholderData: keepPreviousData,
  });

  const errorFechas = detallesDe(consulta.error).map((d) => d.mensaje)[0];

  return (
    <main className={css.pagina}>
      <h1 className={css.titulo}>Ingresos</h1>

      <div className={css.controles}>
        <nav aria-label="Periodo">
          <ul className={css.atajos}>
            {ATAJOS.map((atajo) => (
              <li key={atajo}>
                <Link
                  to={{ search: aParams(periodoDe(atajo, hoy)).toString() }}
                  className={css.atajo}
                  aria-current={atajoActual === atajo ? "true" : undefined}
                >
                  {ETIQUETA_ATAJO[atajo]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {/* key: si la URL cambia (un atajo, Atrás), el formulario vuelve a empezar con las fechas nuevas */}
        <FormularioFechas
          key={params.toString()}
          inicial={periodo}
          error={errorFechas}
          alVer={(nuevo) => setParams(aParams(nuevo))}
        />
      </div>

      <Resultado consulta={consulta} />
    </main>
  );
}

/** Desde / Hasta a la medida. Lo que se escribe es estado local; la URL cambia al darle "Ver". */
function FormularioFechas({ inicial, error, alVer }: { inicial: Periodo; error?: string; alVer: (p: Periodo) => void }) {
  const [desde, setDesde] = useState(inicial.desde ?? "");
  const [hasta, setHasta] = useState(inicial.hasta ?? "");

  function ver(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    alVer({ desde: desde || null, hasta: hasta || null });
  }

  return (
    <form className={css.fechas} onSubmit={ver}>
      <label className={css.campo}>
        <span>Desde</span>
        <input type="date" name="desde" value={desde} onChange={(e) => setDesde(e.target.value)} />
      </label>
      <label className={css.campo}>
        <span>Hasta</span>
        <input type="date" name="hasta" value={hasta} onChange={(e) => setHasta(e.target.value)} />
      </label>
      <button type="submit" className={ui.botonSecundario}>
        Ver
      </button>
      {error && (
        <p className={css.errorFechas} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function Resultado({ consulta }: { consulta: ReturnType<typeof useQuery<ReporteIngresos>> }) {
  const { data, isPending, isError, isPlaceholderData, error, refetch } = consulta;

  if (isPending) {
    return (
      <p className={css.mensaje} role="status">
        Cargando ingresos…
      </p>
    );
  }

  if (isError) {
    // Un 400 ya se explica junto a las fechas.
    if (detallesDe(error).length > 0) return null;
    return (
      <div className={css.mensaje}>
        <div className={ui.aviso} role="alert">
          No pudimos cargar los ingresos.
        </div>
        <button type="button" className={ui.boton} onClick={() => void refetch()}>
          Reintentar
        </button>
      </div>
    );
  }

  const r = data;
  // La API los manda del más viejo al más nuevo; el dueño quiere ver primero lo de hoy.
  const dias = [...r.porDia].reverse();

  return (
    <div className={css.resultado} aria-busy={isPlaceholderData} data-actualizando={isPlaceholderData || undefined}>
      <p className={css.periodo}>
        {r.desde === r.hasta ? formatearFecha(r.desde) : `${formatearFecha(r.desde)} – ${formatearFecha(r.hasta)}`}
      </p>

      <section className={css.total} aria-labelledby="titulo-total">
        <h2 id="titulo-total" className={css.etiqueta}>
          Total
        </h2>
        <p className={css.cifra}>{formatearDinero(r.total)}</p>
        <p className={css.detalle}>{contarPagos(r.pagos)}</p>
      </section>

      <section aria-labelledby="titulo-metodos">
        <h2 id="titulo-metodos" className={css.subtitulo}>
          Por método
        </h2>
        <ul className={css.metodos}>
          {r.porMetodo.map((m) => {
            const pct = porcentaje(m.total, r.total);
            return (
              <li key={m.metodo} className={css.metodo}>
                <span className={css.etiqueta}>{ETIQUETA_METODO[m.metodo]}</span>
                <span className={css.monto}>{formatearDinero(m.total)}</span>
                <span className={css.detalle}>
                  {contarPagos(m.pagos)}
                  {pct !== null && ` · ${pct} %`}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {r.anulados.pagos > 0 && (
        <p className={css.anulados}>
          Anulados en el periodo: {formatearDinero(r.anulados.total)} ({contarPagos(r.anulados.pagos)}). No se suman al total.
        </p>
      )}

      <section aria-labelledby="titulo-dias">
        <h2 id="titulo-dias" className={css.subtitulo}>
          Por día
        </h2>
        {dias.length === 0 ? (
          <p className={css.vacio}>No hubo cobros en este periodo.</p>
        ) : (
          <table className={css.tabla}>
            <thead>
              <tr>
                <th scope="col">Día</th>
                <th scope="col">Pagos</th>
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {dias.map((d) => (
                <tr key={d.fecha}>
                  <th scope="row">{formatearFecha(d.fecha)}</th>
                  <td>{d.pagos}</td>
                  <td>{formatearDinero(d.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
