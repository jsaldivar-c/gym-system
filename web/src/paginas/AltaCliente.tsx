// /clientes/nuevo: el alta rápida de un cliente. Spec 0012.
// Al registrar, lleva directo al cobro (spec 0011): inscribir y cobrar en el mismo momento.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError, detallesDe } from "../api/api-client";
import { useApi } from "../api/api-context";
import { armarCuerpo, CAMPOS_PLEGADOS, CAMPOS_VACIOS, faltantes, type CamposAlta, type CuerpoAlta } from "../clientes/alta";
import type { Cliente } from "../clientes/tipos";
import ui from "../componentes/ui.module.css";
import type { EstadoNavegacion } from "./Ficha";
import css from "./AltaCliente.module.css";

export function AltaCliente() {
  const api = useApi();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  // Un solo objeto con todo el formulario: cambiar un campo es `cambiar("email")`.
  const [campos, setCampos] = useState<CamposAlta>(CAMPOS_VACIOS);
  // Los errores de "falta este dato", calculados al intentar registrar.
  const [faltan, setFaltan] = useState<ReturnType<typeof faltantes>>({});
  // "Más datos" es controlado: se abre solo si la API marca un error ahí dentro.
  const [masDatos, setMasDatos] = useState(false);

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

  const cambiar = (campo: keyof CamposAlta) => (e: { target: { value: string } }) => {
    setCampos((anteriores) => ({ ...anteriores, [campo]: e.target.value }));
    // En cuanto escribe, el "Escribe el nombre" de ese campo ya no aplica.
    if (campo in faltan) {
      setFaltan((anteriores) => {
        const resto = { ...anteriores };
        delete resto[campo as keyof typeof resto];
        return resto;
      });
    }
  };

  function registrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    // isPending: con un alta en camino, un segundo clic no hace nada (nunca se crea dos veces).
    if (alta.isPending) return;
    const falta = faltantes(campos);
    setFaltan(falta);
    if (Object.keys(falta).length > 0) return;
    alta.mutate(armarCuerpo(campos));
  }

  // El error de un campo: primero "falta", luego lo que dijo la API.
  const errorDe = (campoApi: string) =>
    faltan[campoApi as keyof typeof faltan] ?? detallesDe(alta.error).find((d) => d.campo === campoApi)?.mensaje;

  const duplicado = alta.error instanceof ApiError && alta.error.status === 409 ? clienteIdDe(alta.error) : null;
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
        {duplicado !== null && (
          <div className={ui.aviso} role="alert">
            <span>
              Ya hay un cliente con ese teléfono.{" "}
              {duplicado && (
                <Link to={`/clientes/${duplicado}`} className={css.enlaceAviso}>
                  Ver su ficha
                </Link>
              )}
            </span>
          </div>
        )}
        {errorGeneral && (
          <div className={ui.aviso} role="alert">
            {errorGeneral}
          </div>
        )}

        <div className={css.fila}>
          <Campo etiqueta="Nombre(s)" error={errorDe("nombres")}>
            <input name="nombres" autoComplete="off" maxLength={80} value={campos.nombres} onChange={cambiar("nombres")} />
          </Campo>
          <Campo etiqueta="Apellidos" error={errorDe("apellidos")}>
            <input name="apellidos" autoComplete="off" maxLength={80} value={campos.apellidos} onChange={cambiar("apellidos")} />
          </Campo>
        </div>
        <Campo etiqueta="Teléfono" error={errorDe("telefono")}>
          <input
            name="telefono"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            maxLength={30}
            placeholder="55 1234 5678"
            value={campos.telefono}
            onChange={cambiar("telefono")}
          />
        </Campo>

        <details className={css.masDatos} open={masDatos} onToggle={(e) => setMasDatos(e.currentTarget.open)}>
          <summary>Más datos (opcional)</summary>
          <div className={css.contenido}>
            <div className={css.fila}>
              <Campo etiqueta="Email" error={errorDe("email")}>
                <input name="email" type="email" autoComplete="off" maxLength={254} value={campos.email} onChange={cambiar("email")} />
              </Campo>
              <Campo etiqueta="Fecha de nacimiento" error={errorDe("fechaNacimiento")}>
                <input name="fechaNacimiento" type="date" value={campos.fechaNacimiento} onChange={cambiar("fechaNacimiento")} />
              </Campo>
            </div>

            <fieldset className={css.grupo}>
              <legend>Contacto de emergencia</legend>
              <div className={css.fila}>
                <Campo etiqueta="Nombre del contacto" error={errorDe("contactoEmergencia.nombre")}>
                  <input name="contactoNombre" autoComplete="off" maxLength={80} value={campos.contactoNombre} onChange={cambiar("contactoNombre")} />
                </Campo>
                <Campo etiqueta="Parentesco" error={errorDe("contactoEmergencia.parentesco")}>
                  <input
                    name="contactoParentesco"
                    autoComplete="off"
                    maxLength={80}
                    placeholder="Mamá, pareja, amigo…"
                    value={campos.contactoParentesco}
                    onChange={cambiar("contactoParentesco")}
                  />
                </Campo>
              </div>
              <Campo etiqueta="Teléfono del contacto" error={errorDe("contactoEmergencia.telefono")}>
                <input
                  name="contactoTelefono"
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  maxLength={30}
                  value={campos.contactoTelefono}
                  onChange={cambiar("contactoTelefono")}
                />
              </Campo>
            </fieldset>

            <Campo etiqueta="Notas" error={errorDe("notas")} ayuda="No anotes datos de salud (lesiones, enfermedades).">
              <textarea name="notas" rows={3} maxLength={500} value={campos.notas} onChange={cambiar("notas")} />
            </Campo>
          </div>
        </details>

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

/** Una etiqueta con su campo, una ayuda opcional y su error. El <label> envuelve al input: no hace falta `id`. */
function Campo({ etiqueta, error, ayuda, children }: { etiqueta: string; error?: string; ayuda?: string; children: ReactNode }) {
  return (
    <label className={css.campo} data-con-error={error ? true : undefined}>
      <span>{etiqueta}</span>
      {children}
      {ayuda && <span className={css.ayuda}>{ayuda}</span>}
      {error && <span className={css.error}>{error}</span>}
    </label>
  );
}

/** El `clienteId` que la API manda en el 409 (spec 0004), para abrir la ficha existente. "" si no viene. */
function clienteIdDe(error: ApiError): string {
  const id = (error.cuerpo as { clienteId?: unknown } | null)?.clienteId;
  return typeof id === "string" ? id : "";
}
