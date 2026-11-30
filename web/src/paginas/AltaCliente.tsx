// /clientes/nuevo: el alta rápida de un cliente. Spec 0012.
// Al registrar, lleva directo al cobro (spec 0011): inscribir y cobrar en el mismo momento.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError, detallesDe } from "../api/api-client";
import { useApi } from "../api/api-context";
import { armarCuerpo, CAMPOS_PLEGADOS, CAMPOS_VACIOS, faltantes, type CuerpoAlta } from "../clientes/alta";
import type { Cliente } from "../clientes/tipos";
import { useFormularioCliente } from "../clientes/use-formulario-cliente";
import { AvisoDuplicado } from "../componentes/AvisoDuplicado";
import { CamposCliente } from "../componentes/CamposCliente";
import css from "../componentes/FormularioCliente.module.css";
import ui from "../componentes/ui.module.css";
import type { EstadoNavegacion } from "./Ficha";

export function AltaCliente() {
  const api = useApi();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const formulario = useFormularioCliente(() => CAMPOS_VACIOS);
  const { campos, setFaltan, setMasDatos } = formulario;

  const alta = useMutation({
    mutationFn: (cuerpo: CuerpoAlta) => api.post<Cliente>("/clientes", cuerpo),
    onSuccess: async (cliente) => {
      // La lista ya no está al día: tiene un cliente nuevo.
      await queryClient.invalidateQueries({ queryKey: ["clientes"] });
      const estado: EstadoNavegacion = { creado: true };
      // replace: "Atrás" desde el cobro no debe reabrir un alta que ya se hizo.
      void navigate(`/clientes/${cliente.id}/cobrar`, { replace: true, state: estado });
    },
    onError: (error) => {
      if (detallesDe(error).some((d) => CAMPOS_PLEGADOS.includes(d.campo))) setMasDatos(true);
    },
  });

  function registrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    // isPending: con un alta en camino, un segundo clic no hace nada (nunca se crea dos veces).
    if (alta.isPending) return;
    const falta = faltantes(campos);
    setFaltan(falta);
    if (Object.keys(falta).length > 0) return;
    alta.mutate(armarCuerpo(campos));
  }

  const errorGeneral =
    alta.isError && !(alta.error instanceof ApiError && alta.error.status < 500)
      ? "No pudimos registrar al cliente. Revisa tu conexión e inténtalo de nuevo."
      : null;

  return (
    <main className={css.pagina}>
      <Link to="/clientes" className={css.volver}>
        ← Clientes
      </Link>
      <h1 className={css.titulo}>Nuevo cliente</h1>

      {/* noValidate: los mensajes los pone la app, en español y junto a cada campo */}
      <form className={css.formulario} onSubmit={registrar} noValidate>
        <AvisoDuplicado error={alta.error} texto="Ya hay un cliente con ese teléfono." />
        {errorGeneral && (
          <div className={ui.aviso} role="alert">
            {errorGeneral}
          </div>
        )}

        <CamposCliente {...formulario} error={(campo) => formulario.errorDe(campo, alta.error)} />

        <div className={ui.acciones}>
          <button type="submit" className={ui.boton} disabled={alta.isPending}>
            {alta.isPending ? "Registrando…" : "Registrar"}
          </button>
          <Link to="/clientes" className={ui.botonSecundario}>
            Cancelar
          </Link>
        </div>
      </form>
    </main>
  );
}
