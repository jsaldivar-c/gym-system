// Las reglas de la contraseña que se revisan en el navegador (spec 0020).
// Lo demás (contraseñas débiles conocidas, el mínimo real) lo decide Supabase.

export const MINIMO = 8;

export function revisarContrasena(nueva: string, repetida: string): { nueva?: string; repetida?: string } {
  return {
    ...(nueva.length < MINIMO && { nueva: `Debe tener al menos ${MINIMO} caracteres` }),
    ...(nueva.length >= MINIMO && repetida !== nueva && { repetida: "Las contraseñas no coinciden" }),
  };
}
