// /definir-contrasena: a donde llevan los correos de invitación (spec 0018) y de "¿Olvidaste tu contraseña?". Spec 0020.
// Al abrir el enlace, Supabase lee el token de la URL y abre la sesión; aquí solo se elige la contraseña.
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import type { ResultadoDefinir } from "../auth/auth-client";
import css from "../componentes/Acceso.module.css";
import { PantallaAcceso } from "../componentes/PantallaAcceso";
import { PantallaCargando } from "../componentes/PantallaEstado";
import ui from "../componentes/ui.module.css";
import { MINIMO, revisarContrasena } from "../auth/contrasena";
import { useAuth, useSesion } from "../sesion/sesion-context";

const ERRORES: Record<"debil" | "repetida" | "red", string> = {
  debil: "Esa contraseña es muy fácil de adivinar. Prueba con una más larga.",
  repetida: "Debe ser distinta de tu contraseña anterior.",
  red: "No pudimos conectar. Revisa tu internet e inténtalo de nuevo.",
};

export function DefinirContrasena() {
  const auth = useAuth();
  const { estado } = useSesion();
  const [nueva, setNueva] = useState("");
  const [repetida, setRepetida] = useState("");
  const [errores, setErrores] = useState<ReturnType<typeof revisarContrasena>>({});
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoDefinir | null>(null);

  // Un enlace caducado se sabe desde la URL: no hace falta esperar a la sesión ni al perfil.
  // Sin sesión tampoco hay a quién cambiarle la contraseña (el enlace ya se usó o no venía de un correo).
  const enlaceRoto = auth.enlaceFallido() || estado === "sin-sesion" || (resultado && !resultado.ok && resultado.motivo === "sin-sesion");
  if (!enlaceRoto && estado === "cargando" && !resultado) return <PantallaCargando />;
  if (enlaceRoto) {
    return (
      <PantallaAcceso>
        <div className={css.formulario}>
          <h1 className={css.titulo}>Elige tu contraseña</h1>
          <div className={ui.aviso} role="alert">
            Este enlace ya no sirve: caducó o ya se usó.
          </div>
          <Link to="/recuperar" className={ui.boton}>
            Pedir un enlace nuevo
          </Link>
        </div>
      </PantallaAcceso>
    );
  }

  if (resultado?.ok) {
    return (
      <PantallaAcceso>
        <div className={css.formulario}>
          <h1 className={css.titulo}>Elige tu contraseña</h1>
          <p className={css.exito} role="status">
            Listo, tu contraseña quedó guardada.
          </p>
          <Link to="/" className={ui.boton}>
            Entrar al sistema
          </Link>
        </div>
      </PantallaAcceso>
    );
  }

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando) return;
    const encontrados = revisarContrasena(nueva, repetida);
    setErrores(encontrados);
    if (Object.keys(encontrados).length > 0) return;
    setEnviando(true);
    setResultado(await auth.definirContrasena(nueva));
    setEnviando(false);
  }

  const errorGeneral = resultado && !resultado.ok && resultado.motivo !== "sin-sesion" ? ERRORES[resultado.motivo] : null;

  return (
    <PantallaAcceso>
      <form className={css.formulario} onSubmit={guardar} noValidate>
        <h1 className={css.titulo}>Elige tu contraseña</h1>
        <p className={css.nota}>Usa al menos {MINIMO} caracteres. Una frase larga es más segura y más fácil de recordar.</p>

        {errorGeneral && (
          <div className={ui.aviso} role="alert">
            {errorGeneral}
          </div>
        )}

        <label className={css.campo}>
          <span>Contraseña nueva</span>
          {/* new-password: el gestor de contraseñas ofrece generar una */}
          <input type="password" name="nueva" autoComplete="new-password" value={nueva} onChange={(e) => setNueva(e.target.value)} />
          {errores.nueva && <span className={css.error}>{errores.nueva}</span>}
        </label>
        <label className={css.campo}>
          <span>Repite la contraseña</span>
          <input type="password" name="repetida" autoComplete="new-password" value={repetida} onChange={(e) => setRepetida(e.target.value)} />
          {errores.repetida && <span className={css.error}>{errores.repetida}</span>}
        </label>

        <button type="submit" className={ui.boton} disabled={enviando}>
          {enviando ? "Guardando…" : "Guardar contraseña"}
        </button>
      </form>
    </PantallaAcceso>
  );
}
