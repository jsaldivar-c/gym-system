// /planes/nuevo y /planes/:id/editar: crear o cambiar un plan. Spec 0017.
// Una sola página para las dos cosas: si la ruta trae :id, edita; si no, crea.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ApiError, detallesDe, mensajeDe } from "../api/api-client";
import { useApi } from "../api/api-context";
import type { Plan } from "../clientes/tipos";
import { Campo } from "../componentes/Campo";
import css from "../componentes/Formulario.module.css";
import ui from "../componentes/ui.module.css";
import {
  armarCambiosPlan,
  camposDePlan,
  consultaPlanes,
  duracionTexto,
  faltantesPlan,
  limpiarPrecio,
  PLAN_VACIO,
  type CamposPlan,
} from "../planes/formulario";
import type { EstadoPlanes } from "./Planes";

const DURACIONES = Array.from({ length: 24 }, (_, i) => i + 1);

export function FormularioPlan() {
  const { id } = useParams();
  const api = useApi();
  // Al editar, el plan sale de la misma lista que la pantalla de Planes: si vienes de ahí, ya está en la caché.
  const planes = useQuery({ ...consultaPlanes(api), enabled: id !== undefined });

  if (id === undefined) return <Formulario />;
  if (planes.isPending) return <p role="status">Cargando…</p>;
  if (planes.isError) {
    return (
      <main className={css.pagina}>
        <div className={ui.aviso} role="alert">
          No pudimos cargar el plan.
        </div>
        <button type="button" className={ui.boton} onClick={() => void planes.refetch()}>
          Reintentar
        </button>
      </main>
    );
  }
  const plan = planes.data.data.find((p) => p.id === id);
  if (!plan) {
    return (
      <main className={css.pagina}>
        <h1 className={css.titulo}>Este plan no existe</h1>
        <Link to="/planes" className={ui.botonSecundario}>
          Ir a Planes
        </Link>
      </main>
    );
  }
  return <Formulario plan={plan} />;
}

function Formulario({ plan }: { plan?: Plan }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const editando = plan !== undefined;

  const [original] = useState(() => (plan ? camposDePlan(plan) : PLAN_VACIO));
  const [campos, setCampos] = useState(original);
  const [faltan, setFaltan] = useState<ReturnType<typeof faltantesPlan>>({});

  const volver = (estado?: EstadoPlanes) => void navigate("/planes", { replace: true, state: estado });

  const guardado = useMutation({
    mutationFn: (cuerpo: Partial<CamposPlan>) =>
      plan ? api.patch<Plan>(`/planes/${encodeURIComponent(plan.id)}`, cuerpo) : api.post<Plan>("/planes", cuerpo),
    onSuccess: async () => {
      // ["planes"] es el prefijo de esta lista y de los planes activos del cobro: las dos se refrescan.
      await queryClient.invalidateQueries({ queryKey: ["planes"] });
      volver({ guardado: editando ? "actualizado" : "creado" });
    },
  });

  const cambiar = <K extends keyof CamposPlan>(campo: K, valor: CamposPlan[K]) => {
    setCampos((anteriores) => ({ ...anteriores, [campo]: valor }));
    // En cuanto escribe, el "Escribe el nombre" de ese campo ya no aplica.
    setFaltan((anteriores) => {
      const resto = { ...anteriores };
      delete resto[campo as keyof typeof resto];
      return resto;
    });
  };

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (guardado.isPending) return;
    const falta = faltantesPlan(campos);
    setFaltan(falta);
    if (Object.keys(falta).length > 0) return;

    if (!editando) {
      return guardado.mutate({ nombre: campos.nombre.trim(), precio: limpiarPrecio(campos.precio), duracionMeses: campos.duracionMeses });
    }
    const cambios = armarCambiosPlan(original, campos);
    if (Object.keys(cambios).length === 0) return volver();
    guardado.mutate(cambios);
  }

  const error = guardado.error;
  const errorDe = (campo: "nombre" | "precio" | "duracionMeses") =>
    (campo !== "duracionMeses" ? faltan[campo] : undefined) ?? detallesDe(error).find((d) => d.campo === campo)?.mensaje;
  const errorGeneral = !guardado.isError
    ? null
    : error instanceof ApiError && error.status === 409
      ? (mensajeDe(error) ?? "Ya existe un plan con ese nombre.")
      : error instanceof ApiError && error.status === 404
        ? "Este plan no existe."
        : error instanceof ApiError && error.status === 400
          ? null
          : "No pudimos guardar el plan. Revisa tu conexión e inténtalo de nuevo.";

  return (
    <main className={css.pagina}>
      <Link to="/planes" className={css.volver}>
        ← Planes
      </Link>
      <h1 className={css.titulo}>{editando ? `Editar ${plan.nombre}` : "Nuevo plan"}</h1>

      <form className={css.formulario} onSubmit={guardar} noValidate>
        {errorGeneral && (
          <div className={ui.aviso} role="alert">
            {errorGeneral}
          </div>
        )}

        <Campo etiqueta="Nombre" error={errorDe("nombre")}>
          <input
            name="nombre"
            autoComplete="off"
            maxLength={60}
            placeholder="Mensual, Trimestral…"
            value={campos.nombre}
            onChange={(e) => cambiar("nombre", e.target.value)}
          />
        </Campo>

        <div className={css.fila}>
          <Campo
            etiqueta="Precio"
            error={errorDe("precio")}
            ayuda={editando ? "Cambiar el precio no cambia lo que ya pagaron tus clientes." : undefined}
          >
            {/* Texto, no type="number": el dinero viaja como texto (spec 0003) y así se aceptan "$1,500.00" */}
            <input
              name="precio"
              inputMode="decimal"
              autoComplete="off"
              maxLength={16}
              placeholder="500.00"
              value={campos.precio}
              onChange={(e) => cambiar("precio", e.target.value)}
            />
          </Campo>
          <Campo etiqueta="Duración" error={errorDe("duracionMeses")}>
            <select name="duracionMeses" value={campos.duracionMeses} onChange={(e) => cambiar("duracionMeses", Number(e.target.value))}>
              {DURACIONES.map((m) => (
                <option key={m} value={m}>
                  {duracionTexto(m)}
                </option>
              ))}
            </select>
          </Campo>
        </div>

        {editando && (
          <label className={css.casilla}>
            <input type="checkbox" name="activo" checked={campos.activo} onChange={(e) => cambiar("activo", e.target.checked)} />
            Disponible para nuevas membresías
          </label>
        )}

        <div className={ui.acciones}>
          <button type="submit" className={ui.boton} disabled={guardado.isPending}>
            {guardado.isPending ? "Guardando…" : "Guardar"}
          </button>
          <Link to="/planes" className={ui.botonSecundario}>
            Cancelar
          </Link>
        </div>
      </form>
    </main>
  );
}
