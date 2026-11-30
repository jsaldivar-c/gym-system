// Los campos del formulario de cliente: los mismos en el alta (spec 0012) y en la edición (spec 0015).
// Solo dibuja: el estado vive en useFormularioCliente, en la página que lo usa.
import type { ReactNode } from "react";
import type { CamposAlta } from "../clientes/alta";
import type { CambiarCampo } from "../clientes/use-formulario-cliente";
import css from "./FormularioCliente.module.css";

interface Props<T extends CamposAlta> {
  campos: T;
  cambiar: CambiarCampo<T>;
  /** El mensaje de error de un campo de la API ("email", "contactoEmergencia.telefono"…). */
  error: (campoApi: string) => string | undefined;
  masDatos: boolean;
  setMasDatos: (abierto: boolean) => void;
}

export function CamposCliente<T extends CamposAlta>({ campos, cambiar, error, masDatos, setMasDatos }: Props<T>) {
  // La fecha de inscripción solo existe en la edición: si los campos la traen, se muestra.
  const inscripcion = "fechaInscripcion" in campos ? String(campos.fechaInscripcion) : null;

  return (
    <>
      <div className={css.fila}>
        <Campo etiqueta="Nombre(s)" error={error("nombres")}>
          <input name="nombres" autoComplete="off" maxLength={80} value={campos.nombres} onChange={cambiar("nombres")} />
        </Campo>
        <Campo etiqueta="Apellidos" error={error("apellidos")}>
          <input name="apellidos" autoComplete="off" maxLength={80} value={campos.apellidos} onChange={cambiar("apellidos")} />
        </Campo>
      </div>
      <Campo etiqueta="Teléfono" error={error("telefono")}>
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
            <Campo etiqueta="Email" error={error("email")}>
              <input name="email" type="email" autoComplete="off" maxLength={254} value={campos.email} onChange={cambiar("email")} />
            </Campo>
            <Campo etiqueta="Fecha de nacimiento" error={error("fechaNacimiento")}>
              <input name="fechaNacimiento" type="date" value={campos.fechaNacimiento} onChange={cambiar("fechaNacimiento")} />
            </Campo>
          </div>

          {inscripcion !== null && (
            <Campo etiqueta="Fecha de inscripción" error={error("fechaInscripcion")}>
              <input name="fechaInscripcion" type="date" value={inscripcion} onChange={cambiar("fechaInscripcion" as keyof T)} />
            </Campo>
          )}

          <fieldset className={css.grupo}>
            <legend>Contacto de emergencia</legend>
            <div className={css.fila}>
              <Campo etiqueta="Nombre del contacto" error={error("contactoEmergencia.nombre")}>
                <input name="contactoNombre" autoComplete="off" maxLength={80} value={campos.contactoNombre} onChange={cambiar("contactoNombre")} />
              </Campo>
              <Campo etiqueta="Parentesco" error={error("contactoEmergencia.parentesco")}>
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
            <Campo etiqueta="Teléfono del contacto" error={error("contactoEmergencia.telefono")}>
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

          <Campo etiqueta="Notas" error={error("notas")} ayuda="No anotes datos de salud (lesiones, enfermedades).">
            <textarea name="notas" rows={3} maxLength={500} value={campos.notas} onChange={cambiar("notas")} />
          </Campo>
        </div>
      </details>
    </>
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
