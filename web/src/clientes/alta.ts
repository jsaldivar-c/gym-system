// El alta de cliente (spec 0012): lo que se captura y cómo se convierte en el cuerpo del POST /clientes.
// Funciones puras, sin React: se prueban con un simple expect.

/** Lo que hay en el formulario: todo es texto, tal como lo escribió la persona. */
export interface CamposAlta {
  nombres: string;
  apellidos: string;
  telefono: string;
  email: string;
  fechaNacimiento: string;
  contactoNombre: string;
  contactoParentesco: string;
  contactoTelefono: string;
  notas: string;
}

export const CAMPOS_VACIOS: CamposAlta = {
  nombres: "",
  apellidos: "",
  telefono: "",
  email: "",
  fechaNacimiento: "",
  contactoNombre: "",
  contactoParentesco: "",
  contactoTelefono: "",
  notas: "",
};

/** Lo que espera POST /clientes (spec 0004). Los opcionales solo van si tienen texto. */
export interface CuerpoAlta {
  nombres: string;
  apellidos: string;
  telefono: string;
  email?: string;
  fechaNacimiento?: string;
  contactoEmergencia?: { nombre?: string; parentesco?: string; telefono?: string };
  notas?: string;
}

/** `{ clave: valor }` si el valor tiene texto; `{}` si está vacío. Se "esparce" con `...`. */
const siHay = <K extends string>(clave: K, valor: string) => {
  const limpio = valor.trim();
  return (limpio ? { [clave]: limpio } : {}) as Partial<Record<K, string>>;
};

/** Limpia espacios y quita lo vacío: la API recibe solo lo que la persona capturó. */
export function armarCuerpo(c: CamposAlta): CuerpoAlta {
  const contacto = {
    ...siHay("nombre", c.contactoNombre),
    ...siHay("parentesco", c.contactoParentesco),
    ...siHay("telefono", c.contactoTelefono),
  };

  return {
    nombres: c.nombres.trim(),
    apellidos: c.apellidos.trim(),
    telefono: c.telefono.trim(),
    ...siHay("email", c.email),
    ...siHay("fechaNacimiento", c.fechaNacimiento),
    ...(Object.keys(contacto).length > 0 && { contactoEmergencia: contacto }),
    ...siHay("notas", c.notas),
  };
}

/** Los obligatorios vacíos, con su mensaje. Lo demás lo valida la API (la fuente de verdad). */
export function faltantes(c: CamposAlta): Partial<Record<"nombres" | "apellidos" | "telefono", string>> {
  return {
    ...(!c.nombres.trim() && { nombres: "Escribe el nombre" }),
    ...(!c.apellidos.trim() && { apellidos: "Escribe los apellidos" }),
    ...(!c.telefono.trim() && { telefono: "Escribe el teléfono" }),
  };
}

/** Los campos de la API que viven dentro de "Más datos": si alguno trae error, se abre. */
export const CAMPOS_PLEGADOS = [
  "fechaInscripcion", // solo en la edición (spec 0015)
  "email",
  "fechaNacimiento",
  "contactoEmergencia",
  "contactoEmergencia.nombre",
  "contactoEmergencia.parentesco",
  "contactoEmergencia.telefono",
  "notas",
];
