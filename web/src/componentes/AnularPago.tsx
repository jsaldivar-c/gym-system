// El formulario para anular un pago, debajo del pago en la ficha. Spec 0016.
// No se borra nada: la API marca el pago ANULADO con quién, cuándo y por qué (spec 0007).
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { ApiError, detallesDe } from "../api/api-client";
import { useApi } from "../api/api-context";
import type { Historial, Membresia, Pago } from "../clientes/tipos";
import css from "./AnularPago.module.css";
import ui from "./ui.module.css";

interface Props {
  pago: Pago;
  clienteId: string;
  onCerrar: () => void;
  onAnulado: () => void;
}

export function AnularPago({ pago, clienteId, onCerrar, onAnulado }: Props) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [motivo, setMotivo] = useState("");
  const [falta, setFalta] = useState(false);

  const anulacion = useMutation({
    mutationFn: (motivoLimpio: string) =>
      api.post<Membresia>(`/pagos/${encodeURIComponent(pago.id)}/anulacion`, { motivo: motivoLimpio }),
    onSuccess: (membresia) => {
      // La API manda la membresía ya actualizada: la cambiamos en la caché del historial sin volver a pedirlo.
      queryClient.setQueryData<Historial>(["membresias", clienteId], (historial) =>
        historial && { ...historial, data: historial.data.map((m) => (m.id === membresia.id ? membresia : m)) },
      );
      // Lo que depende de los pagos se vuelve a pedir: el semáforo, la lista, el dashboard y los ingresos.
      void queryClient.invalidateQueries({ queryKey: ["cliente", clienteId] });
      void queryClient.invalidateQueries({ queryKey: ["clientes"] });
      void queryClient.invalidateQueries({ queryKey: ["ingresos"] });
      onAnulado();
    },
    onError: (error) => {
      // Alguien más lo anuló antes: el historial que vemos está viejo.
      if (error instanceof ApiError && error.status === 409) void queryClient.invalidateQueries({ queryKey: ["membresias", clienteId] });
    },
  });

  function anular(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (anulacion.isPending) return;
    const limpio = motivo.trim();
    setFalta(!limpio);
    if (limpio) anulacion.mutate(limpio);
  }

  const errorMotivo = falta ? "Escribe el motivo" : detallesDe(anulacion.error).find((d) => d.campo === "motivo")?.mensaje;
  const errorGeneral = mensajeDeError(anulacion.error);

  return (
    <form className={css.formulario} onSubmit={anular} noValidate aria-label="Anular pago">
      {errorGeneral && (
        <div className={ui.aviso} role="alert">
          {errorGeneral}
        </div>
      )}
      <label className={css.campo} data-con-error={errorMotivo ? true : undefined}>
        <span>Motivo</span>
        <input
          name="motivo"
          autoComplete="off"
          maxLength={200}
          placeholder="Cobro duplicado, plan equivocado…"
          value={motivo}
          // El formulario se abre con un clic en "Anular": el foco va directo a lo que hay que escribir.
          autoFocus
          onChange={(e) => {
            setMotivo(e.target.value);
            setFalta(false);
          }}
        />
        {errorMotivo && <span className={css.error}>{errorMotivo}</span>}
      </label>
      <p className={css.advertencia}>El pago queda tachado en el historial y deja de contar en los ingresos. No se puede deshacer.</p>
      <div className={ui.acciones}>
        <button type="submit" className={css.botonPeligro} disabled={anulacion.isPending}>
          {anulacion.isPending ? "Anulando…" : "Anular pago"}
        </button>
        <button type="button" className={ui.botonSecundario} onClick={onCerrar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

/** El mensaje general según la respuesta. Un 400 no tiene: su mensaje va junto al campo. */
function mensajeDeError(error: unknown): string | null {
  if (!error) return null;
  if (error instanceof ApiError) {
    if (error.status === 400) return null;
    if (error.status === 409) return "Este pago ya estaba anulado.";
    if (error.status === 403) return "No tienes permiso para anular pagos.";
    if (error.status === 404) return "Este pago ya no existe.";
  }
  return "No pudimos anular el pago. Revisa tu conexión e inténtalo de nuevo.";
}
