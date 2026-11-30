// /recuperar: pedir el enlace para elegir una contraseña nueva. Spec 0020.
// Siempre responde lo mismo, exista o no el correo: así nadie averigua quién tiene cuenta.
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import type { ResultadoRecuperar } from "../auth/auth-client";
import css from "../componentes/Acceso.module.css";
import { PantallaAcceso } from "../componentes/PantallaAcceso";
import ui from "../componentes/ui.module.css";
import { useAuth } from "../sesion/sesion-context";

const ERRORES: Record<Exclude<ResultadoRecuperar, { ok: true }>["motivo"], string> = {
  limite: "Ya pediste varios enlaces. Espera unos minutos e inténtalo de nuevo.",
  red: "No pudimos conectar. Revisa tu internet e inténtalo de nuevo.",
};

export function Recuperar() {
  const auth = useAuth();
  const [correo, setCorreo] = useState("");
  const [falta, setFalta] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoRecuperar | null>(null);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (enviando) return;
    const limpio = correo.trim();
    setFalta(!limpio);
    if (!limpio) return;
    setEnviando(true);
    setResultado(await auth.pedirRecuperacion(limpio));
    setEnviando(false);
  }

  return (
    <PantallaAcceso>
      <form className={css.formulario} onSubmit={enviar} noValidate>
        <h1 className={css.titulo}>Recuperar contraseña</h1>

        {resultado?.ok ? (
          <p className={css.exito} role="status">
            Si el correo está registrado, te llegará un enlace para elegir una contraseña nueva. Revisa también la carpeta de spam.
          </p>
        ) : (
          <>
            <p className={css.nota}>Te mandaremos un enlace a tu correo para que elijas una contraseña nueva.</p>
            {resultado && !resultado.ok && (
              <div className={ui.aviso} role="alert">
                {ERRORES[resultado.motivo]}
              </div>
            )}
            <label className={css.campo}>
              <span>Correo</span>
              <input type="email" name="correo" autoComplete="username" value={correo} onChange={(e) => setCorreo(e.target.value)} />
              {falta && <span className={css.error}>Escribe tu correo</span>}
            </label>
            <button type="submit" className={ui.boton} disabled={enviando}>
              {enviando ? "Enviando…" : "Enviar enlace"}
            </button>
          </>
        )}

        <Link to="/login" className={css.enlace}>
          ← Volver a iniciar sesión
        </Link>
      </form>
    </PantallaAcceso>
  );
}
