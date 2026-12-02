// Marca como publicado el vídeo de salida/estado.json: el que acaba de generar diario.mjs o el
// preparado en local que acaba de sacar publicar.mjs. El workflow lo ejecuta solo después de subir
// el artefacto.
import { leerJSON } from "./lib/archivos.mjs";
import { configHorario } from "./lib/config.mjs";
import { fechaLocal, franjaDe, franjaDeTexto } from "./lib/dia.mjs";
import { guardarRegistro, leerRegistro, marcarPublicado } from "./lib/registro.mjs";
import { ENVIO_TELEGRAM, ESTADO, esPrincipal, rutaGuion } from "./lib/rutas.mjs";

if (esPrincipal(import.meta)) {
  const estado = await leerJSON(ESTADO);
  const guion = await leerJSON(rutaGuion(estado.video));
  const registro = await leerRegistro();
  const { horas, zona } = configHorario();
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID, FRANJA } = process.env;
  // La franja la decidió toca-hoy.mjs al empezar (el render puede acabar ya fuera de ella).
  // En local, o lanzado a mano fuera de toda franja, la de ahora o ninguna (hora: null).
  const ahora = new Date();
  // telegram.mjs enviar deja constancia solo si mandó el vídeo (si falla o no está configurado, nada).
  const envio = await leerJSON(ENVIO_TELEGRAM, null);
  const { entrada, yaEstaba } = marcarPublicado({
    registro,
    guion,
    ahora,
    fecha: fechaLocal(ahora, zona),
    franja: franjaDeTexto(FRANJA) ?? franjaDe(ahora, horas, zona),
    run: GITHUB_RUN_ID ? `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}` : null,
    telegram: envio?.video === estado.video && envio.enviado === true,
  });
  if (yaEstaba) console.log(`«${entrada.titulo}» ya estaba marcado.`);
  else {
    await guardarRegistro(registro);
    console.log(`Publicado: «${entrada.titulo}» (${entrada.published.date}${entrada.published.hora === null ? "" : `, franja de las ${entrada.published.hora}:00`}).`);
  }
}
