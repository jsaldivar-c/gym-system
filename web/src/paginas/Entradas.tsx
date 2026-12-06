// /entradas: el check-in de recepción (spec 0024). Buscar → registrar → ver el semáforo, en menos de 5 segundos.
// Tres piezas: el buscador (arriba), el resultado del último registro y la lista de entradas de hoy.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useApi } from "../api/api-context";
import type { ApiClient } from "../api/api-client";
import { consultaEntradasDeHoy, resultadoDeError } from "../asistencias/entrada";
import type { AsistenciaRegistrada, ResultadoEntrada } from "../asistencias/tipos";
import { formatearNumero, nombreNatural } from "../clientes/formato";
import type { ClienteConEstado, Pagina } from "../clientes/tipos";
import { BadgeEstado } from "../componentes/BadgeEstado";
import ui from "../componentes/ui.module.css";
import { ListaEntradas } from "./entradas/ListaEntradas";
import { ResultadoEntradaTarjeta } from "./entradas/ResultadoEntrada";
import css from "./Entradas.module.css";

/** La búsqueda de la recepción: la misma de la lista de clientes, pero solo los 5 primeros. */
function opcionesBusqueda(api: ApiClient, buscar: string) {
  const params = new URLSearchParams({ buscar, porPagina: "5" });
  return {
    queryKey: ["clientes", "entrada", buscar],
    queryFn: () => api.get<Pagina<ClienteConEstado>>(`/clientes?${params}`),
  };
}

export function Entradas() {
  const api = useApi();
  const queryClient = useQueryClient();
  const hoy = useQuery(consultaEntradasDeHoy(api));

  // `texto` es lo que se escribe; `buscar` es lo que ya se mandó a la API (300 ms después).
  const [texto, setTexto] = useState("");
  const [buscar, setBuscar] = useState("");
  const [resultado, setResultado] = useState<ResultadoEntrada | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  // Candado SÍNCRONO: un segundo Enter puede llegar antes de que React vuelva a pintar el botón deshabilitado.
  const enCurso = useRef(false);

  useEffect(() => {
    const limpio = texto.trim();
    if (limpio === "") return;
    const temporizador = setTimeout(() => setBuscar(limpio), 300);
    return () => clearTimeout(temporizador);
  }, [texto]);

  // Con el campo vacío no hay búsqueda, sin esperar los 300 ms (se deriva al pintar, sin otro setState).
  const activa = texto.trim() === "" ? "" : buscar;
  const busqueda = useQuery({ ...opcionesBusqueda(api, activa), enabled: activa !== "" });

  const registro = useMutation({
    // Nunca lanza: cada respuesta (201, 409, 404, red) se vuelve un ResultadoEntrada que la pantalla sabe contar.
    mutationFn: async (cliente: ClienteConEstado): Promise<ResultadoEntrada> => {
      try {
        const asistencia = await api.post<AsistenciaRegistrada>(`/clientes/${encodeURIComponent(cliente.id)}/asistencias`, undefined);
        return { tipo: "registrada", asistencia };
      } catch (error) {
        return resultadoDeError(error, cliente);
      }
    },
    onSuccess: (nuevo) => {
      setResultado(nuevo);
      // Con un error de red se conserva lo escrito para reintentar; en los demás casos, listo para el siguiente.
      if (nuevo.tipo !== "error") {
        setTexto("");
        setBuscar("");
      }
      campo.current?.focus();
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["asistencias"] }),
  });

  async function conCandado(accion: () => Promise<unknown>) {
    if (enCurso.current) return;
    enCurso.current = true;
    try {
      await accion();
    } finally {
      enCurso.current = false;
    }
  }

  const registrar = (cliente: ClienteConEstado) => conCandado(() => registro.mutateAsync(cliente));

  /** Enter registra al PRIMER resultado. Si la búsqueda no ha salido (los 300 ms), se hace en ese momento. */
  function alEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const termino = texto.trim();
    if (termino === "") return;
    void conCandado(async () => {
      let pagina: Pagina<ClienteConEstado>;
      try {
        pagina = termino === buscar && busqueda.data ? busqueda.data : await queryClient.fetchQuery(opcionesBusqueda(api, termino));
      } catch {
        setResultado({ tipo: "error" });
        return;
      }
      setBuscar(termino);
      const primero = pagina.data[0];
      if (primero) await registro.mutateAsync(primero);
    });
  }

  const clientes = activa !== "" ? busqueda.data?.data : undefined;

  return (
    <main className={css.pagina}>
      <header className={css.encabezado}>
        <h1 className={css.titulo}>Entradas</h1>
        {hoy.data && <p className={css.total}>{hoy.data.meta.total} hoy</p>}
      </header>

      <form className={css.buscador} role="search" onSubmit={alEnviar}>
        <label>
          <span className="solo-lector">Nombre o número del cliente</span>
          <input
            ref={campo}
            type="search"
            placeholder="Nombre o número del cliente"
            maxLength={100}
            autoFocus
            autoComplete="off"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
        </label>
      </form>

      {activa !== "" && (
        <section aria-label="Resultados de la búsqueda" className={css.resultados}>
          {busqueda.isPending && <p className={css.mensaje}>Buscando…</p>}
          {busqueda.isError && (
            <p className={ui.aviso} role="alert">
              No pudimos buscar. Revisa tu conexión.
            </p>
          )}
          {clientes?.length === 0 && (
            <p className={css.mensaje}>
              No encontramos a nadie con «{activa}». ¿Es nuevo? <Link to="/clientes/nuevo">Nuevo cliente</Link>
            </p>
          )}
          {clientes && clientes.length > 0 && (
            <ul className={css.listaResultados}>
              {clientes.map((c) => (
                <li key={c.id} className={css.candidato}>
                  <span className={css.quien}>
                    <span className={css.nombre}>{nombreNatural(c)}</span>
                    <span className={css.numero}>{formatearNumero(c.numero)}</span>
                  </span>
                  <BadgeEstado estado={c.estado} />
                  <button
                    type="button"
                    className={`${ui.boton} ${css.registrar}`}
                    disabled={registro.isPending}
                    onClick={() => void registrar(c)}
                  >
                    {registro.isPending && registro.variables?.id === c.id ? "Registrando…" : "Registrar entrada"}
                    {/* Con varios resultados, el lector de pantalla necesita saber de quién es cada botón */}
                    {" "}
                    <span className="solo-lector">de {nombreNatural(c)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* role="status": un lector de pantalla anuncia el resultado sin mover el foco del buscador */}
      <div role="status" className={css.zonaResultado}>
        {resultado && <ResultadoEntradaTarjeta resultado={resultado} />}
      </div>

      <ListaEntradas consulta={hoy} />
    </main>
  );
}
