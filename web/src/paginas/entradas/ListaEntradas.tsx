// "Entradas de hoy" (spec 0024): quién entró, a qué hora y con qué estado. Quitar pide confirmación en la fila.
import { useMutation, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { useApi } from "../../api/api-context";
import { ApiError, campoDe } from "../../api/api-client";
import type { Asistencia, ListaAsistencias } from "../../asistencias/tipos";
import { formatearHora, formatearNumero, nombreNatural } from "../../clientes/formato";
import { BadgeEstado } from "../../componentes/BadgeEstado";
import ui from "../../componentes/ui.module.css";
import css from "../Entradas.module.css";

type Aviso = { tipo: "exito" | "error"; texto: string } | null;

export function ListaEntradas({ consulta }: { consulta: UseQueryResult<ListaAsistencias> }) {
  const api = useApi();
  const queryClient = useQueryClient();
  // La fila que está preguntando "¿Quitar…?". Solo una a la vez.
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);

  const quitar = useMutation({
    mutationFn: (asistencia: Asistencia) => api.delete(`/asistencias/${encodeURIComponent(asistencia.id)}`),
    onSuccess: (_nada, asistencia) => setAviso({ tipo: "exito", texto: `Se quitó la entrada de ${nombreNatural(asistencia.cliente)}.` }),
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409 && campoDe(error, "codigo") === "NO_ES_DE_HOY") {
        setAviso({ tipo: "error", texto: "Solo se pueden quitar entradas de hoy." });
      } else if (error instanceof ApiError && error.status === 404) {
        setAviso(null); // alguien más ya la quitó desde otro dispositivo: basta con actualizar la lista
      } else {
        setAviso({ tipo: "error", texto: "No pudimos quitar la entrada. Inténtalo de nuevo." });
      }
    },
    onSettled: () => {
      setConfirmando(null);
      return queryClient.invalidateQueries({ queryKey: ["asistencias"] });
    },
  });

  const { data, isPending, isError, refetch } = consulta;

  return (
    <section className={css.hoy} aria-labelledby="titulo-hoy">
      <h2 id="titulo-hoy" className={css.subtitulo}>
        Entradas de hoy{data && ` · ${data.meta.total}`}
      </h2>

      {aviso && (
        <p className={aviso.tipo === "exito" ? css.exito : ui.aviso} role={aviso.tipo === "exito" ? "status" : "alert"}>
          {aviso.texto}
        </p>
      )}

      {isPending && <p className={css.mensaje}>Cargando entradas…</p>}

      {isError && !data && (
        <div className={css.mensaje}>
          <p className={ui.aviso} role="alert">
            No pudimos cargar las entradas de hoy.
          </p>
          <button type="button" className={ui.botonSecundario} onClick={() => void refetch()}>
            Reintentar
          </button>
        </div>
      )}

      {data?.data.length === 0 && <p className={css.mensaje}>Todavía no entra nadie hoy.</p>}

      {data && data.data.length > 0 && (
        <ul className={css.listaHoy}>
          {data.data.map((a) => (
            <li key={a.id} className={css.fila}>
              <time className={css.hora} dateTime={a.registradaEn}>
                {formatearHora(a.registradaEn)}
              </time>
              <span className={css.quien}>
                <Link to={`/clientes/${a.cliente.id}`} className={css.nombre}>
                  {nombreNatural(a.cliente)}
                </Link>
                <span className={css.numero}>{formatearNumero(a.cliente.numero)}</span>
              </span>
              {/* El estado CON QUE ENTRÓ: no cambia si paga después */}
              <BadgeEstado estado={{ estado: a.estadoAlEntrar, diasRestantes: null }} soloEstado />
              {confirmando === a.id ? (
                <span className={css.confirmar}>
                  <span>¿Quitar la entrada de {nombreNatural(a.cliente)}?</span>
                  <button type="button" className={css.botonPeligro} disabled={quitar.isPending} onClick={() => quitar.mutate(a)}>
                    {quitar.isPending ? "Quitando…" : "Sí, quitar"}
                  </button>
                  <button type="button" className={css.botonTexto} disabled={quitar.isPending} onClick={() => setConfirmando(null)}>
                    No
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className={css.botonTexto}
                  onClick={() => {
                    setAviso(null);
                    setConfirmando(a.id);
                  }}
                >
                  Quitar <span className="solo-lector">la entrada de {nombreNatural(a.cliente)}</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
