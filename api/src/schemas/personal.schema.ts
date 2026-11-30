// Contrato de entrada de /staff (spec 0018).
import { z } from "zod";
import { ROLES } from "../auth/roles.js";
import { texto, tipo } from "./comunes.js";

const nombre = texto(80);

// El mismo formato que el email de clientes (spec 0004), siempre en minúsculas.
const email = z
  .string({ error: tipo("Debe ser texto") })
  .transform((v) => v.trim().toLowerCase())
  .pipe(z.string().max(254, "Debe tener como máximo 254 caracteres").regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, "No es un email válido"));

const rol = z.enum(ROLES, { error: "Debe ser ADMIN, DUENO o RECEPCION" });

// strictObject: gimnasioId, activo o id en el body → 400 (sin asignación masiva).
export const invitarSchema = z.strictObject({ nombre, email, rol });

export const actualizarPersonalSchema = z
  .strictObject({
    nombre: nombre.optional(),
    rol: rol.optional(),
    activo: z.boolean({ error: "Debe ser true o false" }).optional(),
  })
  .refine((datos) => Object.keys(datos).length > 0, "Envía al menos un campo para cambiar");

export type InvitarInput = z.infer<typeof invitarSchema>;
export type ActualizarPersonalInput = z.infer<typeof actualizarPersonalSchema>;
