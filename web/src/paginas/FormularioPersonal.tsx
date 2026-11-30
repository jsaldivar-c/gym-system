// /personal/nuevo (invitar) y /personal/:id/editar. Spec 0019.
// Dos formularios distintos en la misma página: invitar pide correo; editar permite rol y baja.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ApiError, detallesDe, mensajeDe } from "../api/api-client";
import { useApi } from "../api/api-context";
import { Campo } from "../componentes/Campo";
import css from "../componentes/Formulario.module.css";
import ui from "../componentes/ui.module.css";
import {
  armarCambiosMiembro,
  consultaPersonal,
  faltantesInvitacion,
  puedeEditar,
  rolesQuePuedeDar,
  type CamposMiembro,
  type Miembro,
} from "../personal/formulario";
import { NOMBRE_ROL, useSesion, type Rol } from "../sesion/sesion-context";
import type { EstadoPersonal } from "./Personal";

/** El mensaje general de un error de /staff. Un 400 no tiene: va junto a su campo. */
function mensajeGeneral(error: unknown, alFallar: string): string | null {
  if (!error) return null;
  if (error instanceof ApiError) {
    if (error.status === 400) return null;
    if (error.status === 409) return mensajeDe(error) ?? "No se pudo hacer el cambio.";
    if (error.status === 403) return "No tienes permiso para hacer este cambio.";
    if (error.status === 404) return "Esta persona no existe.";
    if (error.status === 502) return "No pudimos enviar la invitación. Inténtalo en unos minutos.";
  }
  return `${alFallar} Revisa tu conexión e inténtalo de nuevo.`;
}

const errorDeCampo = (error: unknown, campo: string) => detallesDe(error).find((d) => d.campo === campo)?.mensaje;

export function FormularioPersonal() {
  const { id } = useParams();
  const api = useApi();
  const { perfil } = useSesion();
  const personal = useQuery({ ...consultaPersonal(api), enabled: id !== undefined });

  if (!perfil) return null;
  if (id === undefined) return <Invitar yo={perfil.rol} />;
  if (personal.isPending) return <p role="status">Cargando…</p>;
  if (personal.isError) {
    return (
      <main className={css.pagina}>
        <div className={ui.aviso} role="alert">
          No pudimos cargar los datos.
        </div>
        <button type="button" className={ui.boton} onClick={() => void personal.refetch()}>
          Reintentar
        </button>
      </main>
    );
  }
  const miembro = personal.data.data.find((m) => m.id === id);
  if (!miembro || !puedeEditar(perfil.rol, miembro)) {
    return (
      <main className={css.pagina}>
        <h1 className={css.titulo}>{miembro ? "No puedes editar a esta persona" : "Esta persona no existe"}</h1>
        <Link to="/personal" className={ui.botonSecundario}>
          Ir a Personal
        </Link>
      </main>
    );
  }
  return <Editar miembro={miembro} yo={perfil.rol} esYo={miembro.id === perfil.id} />;
}

function SelectorRol({ yo, valor, onCambio, disabled }: { yo: Rol; valor: Rol; onCambio: (rol: Rol) => void; disabled?: boolean }) {
  // Si el miembro ya tiene un rol que yo no puedo dar (no pasa hoy), igual se muestra para no mentir.
  const opciones = rolesQuePuedeDar(yo).includes(valor) ? rolesQuePuedeDar(yo) : [valor, ...rolesQuePuedeDar(yo)];
  return (
    <select name="rol" value={valor} disabled={disabled} onChange={(e) => onCambio(e.target.value as Rol)}>
      {opciones.map((r) => (
        <option key={r} value={r}>
          {NOMBRE_ROL[r]}
        </option>
      ))}
    </select>
  );
}

function Invitar({ yo }: { yo: Rol }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [campos, setCampos] = useState({ nombre: "", email: "", rol: "RECEPCION" as Rol });
  const [faltan, setFaltan] = useState<ReturnType<typeof faltantesInvitacion>>({});

  const invitacion = useMutation({
    mutationFn: (cuerpo: typeof campos) => api.post<Miembro>("/staff", cuerpo),
    onSuccess: async (miembro) => {
      await queryClient.invalidateQueries({ queryKey: ["personal"] });
      const estado: EstadoPersonal = { aviso: `Invitación enviada a ${miembro.email ?? "su correo"}.` };
      void navigate("/personal", { replace: true, state: estado });
    },
  });

  const cambiar = (campo: "nombre" | "email") => (e: { target: { value: string } }) => {
    setCampos((c) => ({ ...c, [campo]: e.target.value }));
    setFaltan((f) => ({ ...f, [campo]: undefined }));
  };

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (invitacion.isPending) return;
    const falta = faltantesInvitacion(campos);
    setFaltan(falta);
    if (Object.keys(falta).length > 0) return;
    invitacion.mutate({ nombre: campos.nombre.trim(), email: campos.email.trim(), rol: campos.rol });
  }

  const general = mensajeGeneral(invitacion.error, "No pudimos enviar la invitación.");

  return (
    <main className={css.pagina}>
      <Link to="/personal" className={css.volver}>
        ← Personal
      </Link>
      <h1 className={css.titulo}>Invitar</h1>

      <form className={css.formulario} onSubmit={enviar} noValidate>
        {general && (
          <div className={ui.aviso} role="alert">
            {general}
          </div>
        )}
        <Campo etiqueta="Nombre" error={faltan.nombre ?? errorDeCampo(invitacion.error, "nombre")}>
          <input name="nombre" autoComplete="off" maxLength={80} value={campos.nombre} onChange={cambiar("nombre")} />
        </Campo>
        <div className={css.fila}>
          <Campo
            etiqueta="Correo"
            error={faltan.email ?? errorDeCampo(invitacion.error, "email")}
            ayuda="Le llegará un correo para que elija su contraseña."
          >
            <input name="email" type="email" autoComplete="off" maxLength={254} value={campos.email} onChange={cambiar("email")} />
          </Campo>
          <Campo etiqueta="Rol" error={errorDeCampo(invitacion.error, "rol")}>
            <SelectorRol yo={yo} valor={campos.rol} onCambio={(rol) => setCampos((c) => ({ ...c, rol }))} />
          </Campo>
        </div>

        <div className={ui.acciones}>
          <button type="submit" className={ui.boton} disabled={invitacion.isPending}>
            {invitacion.isPending ? "Enviando invitación…" : "Enviar invitación"}
          </button>
          <Link to="/personal" className={ui.botonSecundario}>
            Cancelar
          </Link>
        </div>
      </form>
    </main>
  );
}

function Editar({ miembro, yo, esYo }: { miembro: Miembro; yo: Rol; esYo: boolean }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [original] = useState<CamposMiembro>(() => ({ nombre: miembro.nombre, rol: miembro.rol, activo: miembro.activo }));
  const [campos, setCampos] = useState(original);
  const [faltaNombre, setFaltaNombre] = useState(false);

  const volver = (estado?: EstadoPersonal) => void navigate("/personal", { replace: true, state: estado });

  const edicion = useMutation({
    mutationFn: (cambios: Partial<CamposMiembro>) => api.patch<Miembro>(`/staff/${encodeURIComponent(miembro.id)}`, cambios),
    onSuccess: async (_, cambios) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["personal"] }),
        // Mi propio nombre sale en la cabecera: viene de GET /me.
        esYo && cambios.nombre !== undefined ? queryClient.invalidateQueries({ queryKey: ["me"] }) : null,
      ]);
      volver({ aviso: "Cambios guardados." });
    },
  });

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (edicion.isPending) return;
    if (!campos.nombre.trim()) return setFaltaNombre(true);
    const cambios = armarCambiosMiembro(original, campos);
    if (Object.keys(cambios).length === 0) return volver();
    edicion.mutate(cambios);
  }

  const general = mensajeGeneral(edicion.error, "No pudimos guardar los cambios.");

  return (
    <main className={css.pagina}>
      <Link to="/personal" className={css.volver}>
        ← Personal
      </Link>
      <h1 className={css.titulo}>Editar a {miembro.nombre}</h1>

      <form className={css.formulario} onSubmit={guardar} noValidate>
        {general && (
          <div className={ui.aviso} role="alert">
            {general}
          </div>
        )}
        <Campo etiqueta="Nombre" error={faltaNombre ? "Escribe el nombre" : errorDeCampo(edicion.error, "nombre")}>
          <input
            name="nombre"
            autoComplete="off"
            maxLength={80}
            value={campos.nombre}
            onChange={(e) => {
              setCampos((c) => ({ ...c, nombre: e.target.value }));
              setFaltaNombre(false);
            }}
          />
        </Campo>
        <p className={css.ayuda}>Correo: {miembro.email ?? "sin correo"} (no se puede cambiar aquí)</p>

        <Campo etiqueta="Rol" error={errorDeCampo(edicion.error, "rol")}>
          <SelectorRol yo={yo} valor={campos.rol} disabled={esYo} onCambio={(rol) => setCampos((c) => ({ ...c, rol }))} />
        </Campo>
        <label className={css.casilla}>
          <input
            type="checkbox"
            name="activo"
            checked={campos.activo}
            disabled={esYo}
            onChange={(e) => setCampos((c) => ({ ...c, activo: e.target.checked }))}
          />
          Puede entrar al sistema
        </label>
        {esYo ? (
          <p className={css.ayuda}>No puedes cambiar tu propio rol ni darte de baja.</p>
        ) : (
          <p className={css.ayuda}>Si la desmarcas, pierde el acceso en su siguiente clic. Sus cobros siguen mostrando su nombre.</p>
        )}

        <div className={ui.acciones}>
          <button type="submit" className={ui.boton} disabled={edicion.isPending}>
            {edicion.isPending ? "Guardando…" : "Guardar"}
          </button>
          <Link to="/personal" className={ui.botonSecundario}>
            Cancelar
          </Link>
        </div>
      </form>
    </main>
  );
}
