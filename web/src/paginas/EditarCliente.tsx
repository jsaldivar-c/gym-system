// /clientes/:id/editar: corregir los datos de un cliente. Spec 0015.
// El mismo formulario que el alta, lleno con lo actual; al guardar manda solo lo que cambió (PATCH).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ApiError, detallesDe } from "../api/api-client";
import { useApi } from "../api/api-context";
import { CAMPOS_PLEGADOS } from "../clientes/alta";
import { consultaCliente } from "../clientes/consultas";
import { armarCambios, camposDe, faltantesEdicion, tieneOpcionales, type CuerpoEdicion } from "../clientes/edicion";
import type { Cliente } from "../clientes/tipos";
import { useFormularioCliente } from "../clientes/use-formulario-cliente";
import { AvisoDuplicado } from "../componentes/AvisoDuplicado";
import { CamposCliente } from "../componentes/CamposCliente";
import css from "../componentes/FormularioCliente.module.css";
import ui from "../componentes/ui.module.css";
import type { EstadoNavegacion } from "./Ficha";

export function EditarCliente() {
  const { id = "" } = useParams();
  const api = useApi();
  // La misma consulta que la ficha: si vienes de ahí, los datos ya están en la caché y el formulario sale lleno al instante.
  const cliente = useQuery(consultaCliente(api, id));

  if (cliente.isPending) {
    return (
      <p className={css.pagina} role="status">
        Cargando…
      </p>
    );
  }
  if (cliente.isError) {
    return cliente.error instanceof ApiError && cliente.error.status === 404 ? (
      <main className={css.pagina}>
        <h1 className={css.titulo}>Este cliente no existe</h1>
        <Link to="/clientes" className={ui.botonSecundario}>
          Ir a Clientes
        </Link>
      </main>
    ) : (
      <main className={css.pagina}>
        <div className={ui.aviso} role="alert">
          No pudimos cargar los datos del cliente.
        </div>
        <button type="button" className={ui.boton} onClick={() => void cliente.refetch()}>
          Reintentar
        </button>
      </main>
    );
  }

  // El formulario se monta solo cuando ya hay datos: así su estado inicial es el cliente, sin efectos que "copien" datos.
  return <Formulario cliente={cliente.data} />;
}

function Formulario({ cliente }: { cliente: Cliente }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const ficha = `/clientes/${cliente.id}`;

  // `original` es una foto de cuando se abrió el formulario: contra ella se compara para saber qué se editó.
  // Va en useState para que no cambie aunque la consulta se refresque en segundo plano.
  const [original] = useState(() => camposDe(cliente));
  const formulario = useFormularioCliente(() => original, { masDatosAbierto: tieneOpcionales(original) });
  const { campos, setFaltan, setMasDatos } = formulario;

  const volverAFicha = (estado?: EstadoNavegacion) => void navigate(ficha, { replace: true, state: estado });

  const edicion = useMutation({
    mutationFn: (cambios: CuerpoEdicion) => api.patch<Cliente>(`/clientes/${encodeURIComponent(cliente.id)}`, cambios),
    onSuccess: async () => {
      // La ficha, la lista y el dashboard muestran datos del cliente: todos se vuelven a pedir.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["cliente", cliente.id] }),
        queryClient.invalidateQueries({ queryKey: ["clientes"] }),
      ]);
      volverAFicha({ editado: true });
    },
    onError: (error) => {
      if (detallesDe(error).some((d) => CAMPOS_PLEGADOS.includes(d.campo))) setMasDatos(true);
    },
  });

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (edicion.isPending) return;
    const falta = faltantesEdicion(campos);
    setFaltan(falta);
    if (Object.keys(falta).length > 0) return;

    const cambios = armarCambios(original, campos);
    // Sin cambios no hay nada que mandar (la API respondería 400 a un body vacío).
    if (Object.keys(cambios).length === 0) return volverAFicha();
    edicion.mutate(cambios);
  }

  const error = edicion.error;
  const errorGeneral = !edicion.isError
    ? null
    : error instanceof ApiError && error.status === 404
      ? "Este cliente ya no existe."
      : error instanceof ApiError && error.status < 500
        ? null // 400 y 409 se muestran junto al campo o con su propio aviso
        : "No pudimos guardar los cambios. Revisa tu conexión e inténtalo de nuevo.";

  return (
    <main className={css.pagina}>
      <Link to={ficha} className={css.volver}>
        ← {cliente.nombres} {cliente.apellidos}
      </Link>
      <h1 className={css.titulo}>Editar datos</h1>

      <form className={css.formulario} onSubmit={guardar} noValidate>
        <AvisoDuplicado error={error} texto="Ya hay otro cliente con ese teléfono." />
        {errorGeneral && (
          <div className={ui.aviso} role="alert">
            {errorGeneral}
          </div>
        )}

        <CamposCliente {...formulario} error={(campo) => formulario.errorDe(campo, error)} />

        <div className={ui.acciones}>
          <button type="submit" className={ui.boton} disabled={edicion.isPending}>
            {edicion.isPending ? "Guardando…" : "Guardar"}
          </button>
          <Link to={ficha} className={ui.botonSecundario}>
            Cancelar
          </Link>
        </div>
      </form>
    </main>
  );
}
