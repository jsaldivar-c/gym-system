// /clientes: buscar, filtrar por estado y paginar. Spec 0010.
// La URL es la fuente de verdad de los filtros: recargar, "Atrás" o compartir el enlace los conserva.
import { keepPreviousData, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useApi } from "../api/api-context";
import { aParamsUrl, aQueryApi, leerFiltros, type Filtros } from "../clientes/filtros";
import { contarClientes, ETIQUETA_FILTRO, formatearNumero, formatearTelefono, nombreCompleto } from "../clientes/formato";
import { ESTADOS, type ClienteConEstado, type Pagina } from "../clientes/tipos";
import { BadgeEstado } from "../componentes/BadgeEstado";
import ui from "../componentes/ui.module.css";
import css from "./Clientes.module.css";

/** Un enlace a la misma pantalla con otros filtros: `{ search: "?estado=VENCIDO" }`. */
const conFiltros = (filtros: Filtros) => ({ search: aParamsUrl(filtros).toString() });

export function Clientes() {
  const api = useApi();
  const [params, setParams] = useSearchParams();
  const filtros = leerFiltros(params);

  const consulta = useQuery({
    // Cada combinación de filtros es una entrada distinta en la caché: volver a una página ya vista es instantáneo.
    queryKey: ["clientes", filtros],
    queryFn: () => api.get<Pagina<ClienteConEstado>>(`/clientes?${aQueryApi(filtros)}`),
    // Mientras llega la página nueva, seguimos mostrando la anterior (sin parpadeo).
    placeholderData: keepPreviousData,
  });

  const hayFiltros = filtros.buscar !== "" || filtros.estado !== null;

  return (
    <main className={css.pagina}>
      <header className={css.encabezado}>
        <h1 className={css.titulo}>Clientes</h1>
        {consulta.data && <p className={css.total}>{contarClientes(consulta.data.meta.total)}</p>}
        <Link to="/clientes/nuevo" className={`${ui.boton} ${css.nuevo}`}>
          Nuevo cliente
        </Link>
      </header>

      <div className={css.controles}>
        <Buscador
          valor={filtros.buscar}
          // replace: escribir no debe llenar el historial con una entrada por búsqueda
          alBuscar={(buscar) => setParams(aParamsUrl({ ...filtros, buscar, pagina: 1 }), { replace: true })}
        />
        <nav aria-label="Filtrar por estado">
          <ul className={css.filtros}>
            {[null, ...ESTADOS].map((estado) => (
              <li key={estado ?? "TODOS"}>
                <Link
                  to={conFiltros({ ...filtros, estado, pagina: 1 })}
                  className={css.filtro}
                  aria-current={filtros.estado === estado ? "true" : undefined}
                >
                  {estado ? ETIQUETA_FILTRO[estado] : "Todos"}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <Resultado consulta={consulta} filtros={filtros} hayFiltros={hayFiltros} />
    </main>
  );
}

/** Busca solo, 300 ms después de dejar de escribir (debounce). */
function Buscador({ valor, alBuscar }: { valor: string; alBuscar: (buscar: string) => void }) {
  // El texto que se está escribiendo es estado LOCAL: la URL solo cambia al terminar de escribir.
  const [texto, setTexto] = useState(valor);

  // Si la URL cambia desde fuera (Atrás, "Quitar filtros"), el campo la sigue.
  // Se ajusta durante el render, sin useEffect: es el patrón que recomienda React para esto.
  const [valorAnterior, setValorAnterior] = useState(valor);
  if (valor !== valorAnterior) {
    setValorAnterior(valor);
    if (texto.trim() !== valor) setTexto(valor);
  }

  // useEffectEvent: lee siempre el alBuscar más reciente sin reiniciar el temporizador en cada render.
  const buscar = useEffectEvent(alBuscar);
  useEffect(() => {
    const limpio = texto.trim();
    if (limpio === valor) return;
    const temporizador = setTimeout(() => buscar(limpio), 300);
    return () => clearTimeout(temporizador); // si sigue escribiendo, se cancela y vuelve a empezar
  }, [texto, valor]);

  return (
    <label className={css.buscador}>
      <span className="solo-lector">Buscar por nombre, teléfono o número</span>
      <input
        type="search"
        placeholder="Buscar por nombre, teléfono o número"
        maxLength={100}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
      />
    </label>
  );
}

function Resultado({
  consulta,
  filtros,
  hayFiltros,
}: {
  consulta: UseQueryResult<Pagina<ClienteConEstado>>;
  filtros: Filtros;
  hayFiltros: boolean;
}) {
  const { data, isPending, isError, isPlaceholderData, refetch } = consulta;

  if (isPending) {
    return (
      <p className={css.mensaje} role="status">
        Cargando clientes…
      </p>
    );
  }

  if (isError && !isPlaceholderData) {
    return (
      <div className={css.mensaje}>
        <div className={ui.aviso} role="alert">
          No pudimos cargar los clientes.
        </div>
        <button type="button" className={ui.boton} onClick={() => void refetch()}>
          Reintentar
        </button>
      </div>
    );
  }

  const { data: clientes, meta } = data!;
  const totalPaginas = Math.max(1, Math.ceil(meta.total / meta.porPagina));

  if (clientes.length === 0) {
    if (meta.total > 0) {
      return (
        <div className={css.mensaje}>
          <p>Esta página ya no tiene clientes.</p>
          <Link to={conFiltros({ ...filtros, pagina: 1 })} className={ui.botonSecundario}>
            Ir a la página 1
          </Link>
        </div>
      );
    }
    return hayFiltros ? (
      <div className={css.mensaje}>
        <p>Nadie coincide con la búsqueda.</p>
        <Link to={{ search: "" }} className={ui.botonSecundario}>
          Quitar filtros
        </Link>
      </div>
    ) : (
      <p className={css.mensaje}>Aún no hay clientes registrados.</p>
    );
  }

  return (
    <>
      {/* aria-busy: avisa que la lista se está actualizando mientras se ve la anterior */}
      <table className={css.tabla} aria-busy={isPlaceholderData} data-actualizando={isPlaceholderData || undefined}>
        <thead>
          <tr>
            <th scope="col">Cliente</th>
            <th scope="col">Teléfono</th>
            <th scope="col">Estado</th>
          </tr>
        </thead>
        <tbody>
          {clientes.map((c) => (
            <tr key={c.id}>
              <th scope="row" className={css.nombre}>
                <Link to={`/clientes/${c.id}`}>{nombreCompleto(c)}</Link>{" "}
                <span className={css.numero}>{formatearNumero(c.numero)}</span>
              </th>
              <td className={css.telefono}>{formatearTelefono(c.telefono)}</td>
              <td className={css.celdaEstado}>
                <BadgeEstado estado={c.estado} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {totalPaginas > 1 && (
        <nav className={css.paginacion} aria-label="Paginación">
          {filtros.pagina > 1 ? (
            <Link to={conFiltros({ ...filtros, pagina: filtros.pagina - 1 })} className={ui.botonSecundario}>
              Anterior
            </Link>
          ) : (
            <span />
          )}
          <p>
            Página {filtros.pagina} de {totalPaginas}
          </p>
          {filtros.pagina < totalPaginas ? (
            <Link to={conFiltros({ ...filtros, pagina: filtros.pagina + 1 })} className={ui.botonSecundario}>
              Siguiente
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
