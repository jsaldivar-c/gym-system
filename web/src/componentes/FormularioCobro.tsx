// El formulario de cobro: plan, método y folio. Spec 0011.
// useQuery LEE datos (los planes); useMutation los ESCRIBE (el POST del cobro).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { detallesDe, mensajeDe } from "../api/api-client";
import { useApi } from "../api/api-context";
import { ETIQUETA_METODO, formatearDinero, formatearDuracion } from "../clientes/formato";
import { METODOS, type Membresia, type MetodoPago, type Plan } from "../clientes/tipos";
import type { EstadoNavegacion } from "../paginas/Ficha";
import css from "./FormularioCobro.module.css";
import ui from "./ui.module.css";

export function FormularioCobro({ clienteId }: { clienteId: string }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const planes = useQuery({
    queryKey: ["planes"],
    queryFn: () => api.get<{ data: Plan[] }>("/planes"),
    select: (r) => r.data.filter((p) => p.activo),
  });

  // Lo que el usuario eligió. `null` = todavía no elige plan.
  const [planElegido, setPlanElegido] = useState<string | null>(null);
  const [metodo, setMetodo] = useState<MetodoPago>("EFECTIVO");
  const [folio, setFolio] = useState("");

  // Con un solo plan, ya viene elegido: un clic menos para recepción.
  const planId = planElegido ?? (planes.data?.length === 1 ? planes.data[0]!.id : null);

  const cobro = useMutation({
    mutationFn: (cuerpo: { planId: string; metodo: MetodoPago; folio?: string }) =>
      api.post<Membresia>(`/clientes/${encodeURIComponent(clienteId)}/membresias`, cuerpo),
    onSuccess: async (membresia) => {
      // La ficha, su historial y TODAS las páginas de la lista ya no están al día: se vuelven a pedir.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["cliente", clienteId] }),
        queryClient.invalidateQueries({ queryKey: ["membresias", clienteId] }),
        queryClient.invalidateQueries({ queryKey: ["clientes"] }),
      ]);
      const estado: EstadoNavegacion = { cobrado: membresia };
      // replace: "Atrás" no debe reabrir el formulario de un cobro que ya se hizo.
      void navigate(`/clientes/${clienteId}`, { replace: true, state: estado });
    },
  });

  function confirmar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    // isPending: si ya hay un cobro en camino, un segundo clic no hace nada (nunca se cobra dos veces).
    if (!planId || cobro.isPending) return;
    const folioLimpio = folio.trim();
    cobro.mutate({ planId, metodo, ...(folioLimpio && { folio: folioLimpio }) });
  }

  const errorDe = (campo: string) => detallesDe(cobro.error).find((d) => d.campo === campo)?.mensaje;
  const errorGeneral =
    cobro.isError && detallesDe(cobro.error).length === 0
      ? (mensajeDe(cobro.error) ?? "No pudimos registrar el cobro. Revisa tu conexión e inténtalo de nuevo.")
      : null;

  return (
    <section className={css.panel} aria-labelledby="titulo-cobro">
      <h2 id="titulo-cobro" className={css.titulo}>
        Cobrar membresía
      </h2>

      {planes.isPending && <p role="status">Cargando planes…</p>}
      {planes.isError && (
        <div className={ui.aviso} role="alert">
          No pudimos cargar los planes.
        </div>
      )}
      {planes.data?.length === 0 && (
        <div className={ui.aviso} role="alert">
          No hay planes activos. Pide al dueño que cree uno.
        </div>
      )}

      {planes.data && planes.data.length > 0 && (
        <form className={css.formulario} onSubmit={confirmar}>
          {errorGeneral && (
            <div className={ui.aviso} role="alert">
              {errorGeneral}
            </div>
          )}

          <fieldset className={css.grupo}>
            <legend>Plan</legend>
            {planes.data.map((p) => (
              <label key={p.id} className={css.opcion}>
                <input
                  type="radio"
                  name="plan"
                  value={p.id}
                  checked={planId === p.id}
                  onChange={() => setPlanElegido(p.id)}
                />
                <span>
                  <strong>{p.nombre}</strong> · {formatearDuracion(p.duracionMeses)} ·{" "}
                  <span className={css.precio}>{formatearDinero(p.precio)}</span>
                </span>
              </label>
            ))}
            {errorDe("planId") && (
              <p className={css.errorCampo} role="alert">
                {errorDe("planId")}
              </p>
            )}
          </fieldset>

          <fieldset className={css.grupo}>
            <legend>Método</legend>
            <div className={css.metodos}>
              {METODOS.map((m) => (
                <label key={m} className={css.opcion}>
                  <input type="radio" name="metodo" value={m} checked={metodo === m} onChange={() => setMetodo(m)} />
                  <span>{ETIQUETA_METODO[m]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <label className={css.campo}>
            <span>
              Folio <span className={css.opcional}>(opcional)</span>
            </span>
            <input
              name="folio"
              maxLength={40}
              placeholder="Número de recibo o referencia"
              value={folio}
              onChange={(e) => setFolio(e.target.value)}
            />
            {errorDe("folio") && <span className={css.errorCampo}>{errorDe("folio")}</span>}
          </label>

          <div className={ui.acciones}>
            <button type="submit" className={ui.boton} disabled={!planId || cobro.isPending}>
              {cobro.isPending ? "Cobrando…" : "Confirmar cobro"}
            </button>
            <Link to={`/clientes/${clienteId}`} className={ui.botonSecundario}>
              Cancelar
            </Link>
          </div>
        </form>
      )}
    </section>
  );
}
