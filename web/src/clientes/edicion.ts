// La edición de un cliente (spec 0015): del cliente de la API al formulario, y del formulario al PATCH.
// Funciones puras, sin React: se prueban con un simple expect.
import { faltantes, type CamposAlta } from "./alta";
import type { Cliente } from "./tipos";

/** Los campos del alta más la fecha de inscripción, que solo se corrige al editar. */
export interface CamposEdicion extends CamposAlta {
  fechaInscripcion: string;
}

type Contacto = { nombre: string | null; parentesco: string | null; telefono: string | null };

/** Lo que acepta PATCH /clientes/:id (spec 0004). Omitir = no cambiar; `null` = borrar. */
export interface CuerpoEdicion {
  nombres?: string;
  apellidos?: string;
  telefono?: string;
  fechaInscripcion?: string;
  email?: string | null;
  fechaNacimiento?: string | null;
  contactoEmergencia?: Contacto | null;
  notas?: string | null;
}

/** Del cliente de la API a los textos del formulario: lo que no tiene (`null`) es un campo vacío. */
export function camposDe(c: Cliente): CamposEdicion {
  return {
    nombres: c.nombres,
    apellidos: c.apellidos,
    telefono: c.telefono,
    fechaInscripcion: c.fechaInscripcion,
    email: c.email ?? "",
    fechaNacimiento: c.fechaNacimiento ?? "",
    contactoNombre: c.contactoEmergencia?.nombre ?? "",
    contactoParentesco: c.contactoEmergencia?.parentesco ?? "",
    contactoTelefono: c.contactoEmergencia?.telefono ?? "",
    notas: c.notas ?? "",
  };
}

const OBLIGATORIOS = ["nombres", "apellidos", "telefono", "fechaInscripcion"] as const;
const OPCIONALES = ["email", "fechaNacimiento", "notas"] as const;
const CONTACTO = { nombre: "contactoNombre", parentesco: "contactoParentesco", telefono: "contactoTelefono" } as const;

/**
 * El cuerpo del PATCH: solo lo que cambió. Un opcional vaciado va como `null` (se borra).
 * El contacto de emergencia se manda completo si cambió cualquiera de sus partes, porque la API lo reemplaza entero.
 * `{}` si no cambió nada.
 */
export function armarCambios(antes: CamposEdicion, ahora: CamposEdicion): CuerpoEdicion {
  const cambio = (campo: keyof CamposEdicion) => ahora[campo].trim() !== antes[campo].trim();
  const cuerpo: CuerpoEdicion = {};

  for (const campo of OBLIGATORIOS) if (cambio(campo)) cuerpo[campo] = ahora[campo].trim();
  for (const campo of OPCIONALES) if (cambio(campo)) cuerpo[campo] = ahora[campo].trim() || null;

  if (Object.values(CONTACTO).some(cambio)) {
    const contacto: Contacto = {
      nombre: ahora.contactoNombre.trim() || null,
      parentesco: ahora.contactoParentesco.trim() || null,
      telefono: ahora.contactoTelefono.trim() || null,
    };
    cuerpo.contactoEmergencia = Object.values(contacto).some(Boolean) ? contacto : null;
  }
  return cuerpo;
}

/** Los obligatorios vacíos, con su mensaje (los del alta más la fecha de inscripción). */
export function faltantesEdicion(c: CamposEdicion): Partial<Record<(typeof OBLIGATORIOS)[number], string>> {
  return {
    ...faltantes(c),
    ...(!c.fechaInscripcion.trim() && { fechaInscripcion: "Escribe la fecha de inscripción" }),
  };
}

/** ¿Tiene algún dato de los que van en "Más datos"? Entonces se abre de entrada. */
export function tieneOpcionales(c: CamposEdicion): boolean {
  return [c.email, c.fechaNacimiento, c.contactoNombre, c.contactoParentesco, c.contactoTelefono, c.notas].some((v) => v.trim());
}
